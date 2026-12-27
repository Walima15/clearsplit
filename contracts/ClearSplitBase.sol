// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title ClearSplitBase
/// @notice Base-exclusive, non-custodial USDC micro-invoice and instant multi-recipient split-pay.
/// @dev USDC never sits in this contract. Payers approve ClearSplitBase, then `payInvoice` or
///      `directSplitPay` pulls USDC and forwards every unit to the configured recipients in the
///      same transaction. Integer division dust is credited to the first recipient so 100% of
///      `amount` settles.
contract ClearSplitBase is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint8 public constant MAX_RECIPIENTS = 10;
    uint8 public constant USDC_DECIMALS = 6;

    IERC20 public immutable usdc;

    enum Status {
        None,
        Open,
        Paid,
        Cancelled
    }

    struct Invoice {
        address creator;
        address payer;
        uint64 expiresAt;
        Status status;
        uint256 amount;
        bytes32 memoHash;
        address[] recipients;
        uint16[] bps;
    }

    mapping(bytes32 invoiceId => Invoice) private _invoices;

    error ZeroAddress();
    error ZeroAmount();
    error ZeroInvoiceId();
    error EmptyRecipients();
    error TooManyRecipients(uint256 count);
    error LengthMismatch();
    error InvalidBpsSum(uint256 sum);
    error DuplicateInvoice(bytes32 invoiceId);
    error InvoiceNotFound(bytes32 invoiceId);
    error InvoiceNotOpen(bytes32 invoiceId);
    error InvoiceExpired(bytes32 invoiceId);
    error InvalidExpiry();
    error NotCreator();

    event InvoiceCreated(
        bytes32 indexed invoiceId,
        address indexed creator,
        uint256 amount,
        uint64 expiresAt,
        bytes32 memoHash,
        address[] recipients,
        uint16[] bps
    );

    event InvoicePaid(
        bytes32 indexed invoiceId,
        address indexed payer,
        address indexed creator,
        uint256 amount
    );

    event DirectSplitSettled(
        address indexed payer,
        bytes32 indexed refHash,
        uint256 amount,
        address[] recipients,
        uint16[] bps
    );

    event InvoiceCancelled(bytes32 indexed invoiceId, address indexed creator);

    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Create an unpaid invoice that any payer can settle later.
    /// @param invoiceId Unique identifier chosen by the creator.
    /// @param amount USDC amount in 6-decimal units.
    /// @param recipients Payout addresses, 1 to 10 entries, no zero address.
    /// @param bps Split weights that must sum to 10_000.
    /// @param expiresAt Unix timestamp after which the invoice cannot be paid. `0` means no expiry.
    /// @param memoHash Optional offchain memo commitment.
    function createInvoice(
        bytes32 invoiceId,
        uint256 amount,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint64 expiresAt,
        bytes32 memoHash
    ) external {
        if (invoiceId == bytes32(0)) revert ZeroInvoiceId();
        if (_invoices[invoiceId].status != Status.None) revert DuplicateInvoice(invoiceId);
        if (amount == 0) revert ZeroAmount();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert InvalidExpiry();
        _validateSplit(recipients, bps);

        Invoice storage invoice = _invoices[invoiceId];
        invoice.creator = msg.sender;
        invoice.expiresAt = expiresAt;
        invoice.status = Status.Open;
        invoice.amount = amount;
        invoice.memoHash = memoHash;
        invoice.recipients = recipients;
        invoice.bps = bps;

        emit InvoiceCreated(invoiceId, msg.sender, amount, expiresAt, memoHash, recipients, bps);
    }

    /// @notice Pay an open invoice. Pulls USDC from the caller and splits it atomically.
    function payInvoice(bytes32 invoiceId) external nonReentrant {
        Invoice storage invoice = _invoices[invoiceId];
        if (invoice.status == Status.None) revert InvoiceNotFound(invoiceId);
        if (invoice.status != Status.Open) revert InvoiceNotOpen(invoiceId);
        if (invoice.expiresAt != 0 && block.timestamp > invoice.expiresAt) {
            revert InvoiceExpired(invoiceId);
        }

        invoice.status = Status.Paid;
        invoice.payer = msg.sender;

        _distribute(msg.sender, invoice.recipients, invoice.bps, invoice.amount);

        emit InvoicePaid(invoiceId, msg.sender, invoice.creator, invoice.amount);
    }

    /// @notice Stateless one-transaction split payment. No invoice is stored.
    function directSplitPay(
        address[] calldata recipients,
        uint16[] calldata bps,
        uint256 amount,
        bytes32 refHash
    ) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        _validateSplit(recipients, bps);
        _distribute(msg.sender, recipients, bps, amount);
        emit DirectSplitSettled(msg.sender, refHash, amount, recipients, bps);
    }

    /// @notice Creator-only cancellation of an unpaid invoice.
    function cancelInvoice(bytes32 invoiceId) external {
        Invoice storage invoice = _invoices[invoiceId];
        if (invoice.status == Status.None) revert InvoiceNotFound(invoiceId);
        if (invoice.status != Status.Open) revert InvoiceNotOpen(invoiceId);
        if (msg.sender != invoice.creator) revert NotCreator();

        invoice.status = Status.Cancelled;
        emit InvoiceCancelled(invoiceId, msg.sender);
    }

    function getInvoice(bytes32 invoiceId)
        external
        view
        returns (
            address creator,
            address payer,
            uint64 expiresAt,
            Status status,
            uint256 amount,
            bytes32 memoHash,
            address[] memory recipients,
            uint16[] memory bps
        )
    {
        Invoice storage invoice = _invoices[invoiceId];
        return (
            invoice.creator,
            invoice.payer,
            invoice.expiresAt,
            invoice.status,
            invoice.amount,
            invoice.memoHash,
            invoice.recipients,
            invoice.bps
        );
    }

    /// @notice Preview recipient amounts, including remainder dust on the first recipient.
    function previewSplit(uint256 amount, uint16[] calldata bps)
        external
        pure
        returns (uint256[] memory amounts)
    {
        uint256 len = bps.length;
        if (len == 0) revert EmptyRecipients();
        amounts = new uint256[](len);
        uint256 allocated;
        for (uint256 i = 1; i < len; ) {
            uint256 share = (amount * uint256(bps[i])) / BPS_DENOMINATOR;
            amounts[i] = share;
            allocated += share;
            unchecked {
                ++i;
            }
        }
        amounts[0] = amount - allocated;
    }

    function _validateSplit(address[] calldata recipients, uint16[] calldata bps) internal pure {
        uint256 len = recipients.length;
        if (len == 0) revert EmptyRecipients();
        if (len > MAX_RECIPIENTS) revert TooManyRecipients(len);
        if (len != bps.length) revert LengthMismatch();

        uint256 sum;
        for (uint256 i = 0; i < len; ) {
            if (recipients[i] == address(0)) revert ZeroAddress();
            sum += bps[i];
            unchecked {
                ++i;
            }
        }
        if (sum != BPS_DENOMINATOR) revert InvalidBpsSum(sum);
    }

    function _distribute(
        address payer,
        address[] memory recipients,
        uint16[] memory bps,
        uint256 amount
    ) internal {
        uint256 len = recipients.length;
        uint256 allocated;
        for (uint256 i = 1; i < len; ) {
            uint256 share = (amount * uint256(bps[i])) / BPS_DENOMINATOR;
            if (share > 0) {
                usdc.safeTransferFrom(payer, recipients[i], share);
            }
            allocated += share;
            unchecked {
                ++i;
            }
        }
        uint256 firstShare = amount - allocated;
        if (firstShare > 0) {
            usdc.safeTransferFrom(payer, recipients[0], firstShare);
        }
    }
}
