// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ClearSplitBase} from "../contracts/ClearSplitBase.sol";
import {MockUSDC} from "../contracts/mocks/MockUSDC.sol";
import {ReentrantUSDC} from "../contracts/mocks/ReentrantUSDC.sol";
import {FalseReturningUSDC} from "../contracts/mocks/FalseReturningUSDC.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract ClearSplitBaseTest is Test {
    MockUSDC internal usdc;
    ClearSplitBase internal splitter;

    address internal creator = makeAddr("creator");
    address internal payer = makeAddr("payer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal stranger = makeAddr("stranger");

    bytes32 internal constant INVOICE_ID = keccak256("invoice-1");
    uint256 internal constant AMOUNT = 1_000_000; // 1 USDC

    event InvoiceCreated(
        bytes32 indexed invoiceId,
        address indexed creator,
        uint256 amount,
        uint64 expiresAt,
        bytes32 memoHash,
        address[] recipients,
        uint16[] bps
    );
    event InvoicePaid(bytes32 indexed invoiceId, address indexed payer, address indexed creator, uint256 amount);
    event DirectSplitSettled(
        address indexed payer, bytes32 indexed refHash, uint256 amount, address[] recipients, uint16[] bps
    );
    event InvoiceCancelled(bytes32 indexed invoiceId, address indexed creator);

    function setUp() public {
        usdc = new MockUSDC();
        splitter = new ClearSplitBase(address(usdc));
        usdc.mint(payer, 100_000_000);
        vm.prank(payer);
        usdc.approve(address(splitter), type(uint256).max);
    }

    function _twoWay() internal view returns (address[] memory recipients, uint16[] memory bps) {
        recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;
        bps = new uint16[](2);
        bps[0] = 7000;
        bps[1] = 3000;
    }

    function _createDefault() internal {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, keccak256("memo"));
    }

    function test_constructorRejectsZeroUsdc() public {
        vm.expectRevert(ClearSplitBase.ZeroAddress.selector);
        new ClearSplitBase(address(0));
    }

    function test_createInvoiceHappyPath() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        uint64 expiresAt = uint64(block.timestamp + 1 days);
        bytes32 memoHash = keccak256("lunch");

        vm.expectEmit(true, true, false, true);
        emit InvoiceCreated(INVOICE_ID, creator, AMOUNT, expiresAt, memoHash, recipients, bps);

        vm.prank(creator);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, expiresAt, memoHash);

        (
            address storedCreator,
            address storedPayer,
            uint64 storedExpiry,
            ClearSplitBase.Status status,
            uint256 storedAmount,
            bytes32 storedMemo,
            address[] memory storedRecipients,
            uint16[] memory storedBps
        ) = splitter.getInvoice(INVOICE_ID);

        assertEq(storedCreator, creator);
        assertEq(storedPayer, address(0));
        assertEq(storedExpiry, expiresAt);
        assertEq(uint8(status), uint8(ClearSplitBase.Status.Open));
        assertEq(storedAmount, AMOUNT);
        assertEq(storedMemo, memoHash);
        assertEq(storedRecipients[0], alice);
        assertEq(storedBps[1], 3000);
    }

    function test_payInvoiceHappyPathAndSplit() public {
        _createDefault();

        vm.expectEmit(true, true, true, true);
        emit InvoicePaid(INVOICE_ID, payer, creator, AMOUNT);

        vm.prank(payer);
        splitter.payInvoice(INVOICE_ID);

        assertEq(usdc.balanceOf(alice), 700_000);
        assertEq(usdc.balanceOf(bob), 300_000);
        assertEq(usdc.balanceOf(address(splitter)), 0);
        assertEq(usdc.balanceOf(payer), 99_000_000);

        (, address storedPayer,, ClearSplitBase.Status status,,,,) = splitter.getInvoice(INVOICE_ID);
        assertEq(storedPayer, payer);
        assertEq(uint8(status), uint8(ClearSplitBase.Status.Paid));
    }

    function test_payInvoiceSendsDustToFirstRecipient() public {
        address[] memory recipients = new address[](3);
        recipients[0] = alice;
        recipients[1] = bob;
        recipients[2] = carol;
        uint16[] memory bps = new uint16[](3);
        bps[0] = 3333;
        bps[1] = 3333;
        bps[2] = 3334;

        uint256 amount = 100; // 100 units cannot divide evenly by 3333 bps
        vm.prank(creator);
        splitter.createInvoice(INVOICE_ID, amount, recipients, bps, 0, bytes32(0));

        vm.prank(payer);
        splitter.payInvoice(INVOICE_ID);

        // 100 * 3333 / 10000 = 33, 100 * 3334 / 10000 = 33, remainder 34 to first.
        assertEq(usdc.balanceOf(bob), 33);
        assertEq(usdc.balanceOf(carol), 33);
        assertEq(usdc.balanceOf(alice), 34);
        assertEq(usdc.balanceOf(alice) + usdc.balanceOf(bob) + usdc.balanceOf(carol), amount);
        assertEq(usdc.balanceOf(address(splitter)), 0);
    }

    function test_previewSplitMatchesSettlement() public view {
        uint16[] memory bps = new uint16[](3);
        bps[0] = 3333;
        bps[1] = 3333;
        bps[2] = 3334;
        uint256[] memory preview = splitter.previewSplit(100, bps);
        assertEq(preview[0], 34);
        assertEq(preview[1], 33);
        assertEq(preview[2], 33);
    }

    function test_directSplitPayHappyPath() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        bytes32 refHash = keccak256("direct-1");

        vm.expectEmit(true, true, false, true);
        emit DirectSplitSettled(payer, refHash, AMOUNT, recipients, bps);

        vm.prank(payer);
        splitter.directSplitPay(recipients, bps, AMOUNT, refHash);

        assertEq(usdc.balanceOf(alice), 700_000);
        assertEq(usdc.balanceOf(bob), 300_000);
        assertEq(usdc.balanceOf(address(splitter)), 0);
    }

    function test_directSplitPayDustToFirstRecipient() public {
        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;
        uint16[] memory bps = new uint16[](2);
        bps[0] = 5000;
        bps[1] = 5000;

        vm.prank(payer);
        splitter.directSplitPay(recipients, bps, 1, keccak256("dust"));

        assertEq(usdc.balanceOf(alice), 1);
        assertEq(usdc.balanceOf(bob), 0);
    }

    function test_cancelInvoiceByCreator() public {
        _createDefault();

        vm.expectEmit(true, true, false, true);
        emit InvoiceCancelled(INVOICE_ID, creator);

        vm.prank(creator);
        splitter.cancelInvoice(INVOICE_ID);

        (,,, ClearSplitBase.Status status,,,,) = splitter.getInvoice(INVOICE_ID);
        assertEq(uint8(status), uint8(ClearSplitBase.Status.Cancelled));

        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvoiceNotOpen.selector, INVOICE_ID));
        splitter.payInvoice(INVOICE_ID);
    }

    function test_cancelRejectsNonCreator() public {
        _createDefault();
        vm.prank(stranger);
        vm.expectRevert(ClearSplitBase.NotCreator.selector);
        splitter.cancelInvoice(INVOICE_ID);
    }

    function test_cancelRejectsPaidInvoice() public {
        _createDefault();
        vm.prank(payer);
        splitter.payInvoice(INVOICE_ID);

        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvoiceNotOpen.selector, INVOICE_ID));
        splitter.cancelInvoice(INVOICE_ID);
    }

    function test_payRejectsExpiredInvoice() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        uint64 expiresAt = uint64(block.timestamp + 10);
        vm.prank(creator);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, expiresAt, bytes32(0));

        vm.warp(expiresAt + 1);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvoiceExpired.selector, INVOICE_ID));
        splitter.payInvoice(INVOICE_ID);
    }

    function test_paySucceedsAtExactExpiryTimestamp() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        uint64 expiresAt = uint64(block.timestamp + 10);
        vm.prank(creator);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, expiresAt, bytes32(0));

        vm.warp(expiresAt);
        vm.prank(payer);
        splitter.payInvoice(INVOICE_ID);
        assertEq(usdc.balanceOf(alice), 700_000);
    }

    function test_createRejectsPastExpiry() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.InvalidExpiry.selector);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, uint64(block.timestamp), bytes32(0));
    }

    function test_duplicateInvoiceIdReverts() public {
        _createDefault();
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.DuplicateInvoice.selector, INVOICE_ID));
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_payTwiceReverts() public {
        _createDefault();
        vm.prank(payer);
        splitter.payInvoice(INVOICE_ID);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvoiceNotOpen.selector, INVOICE_ID));
        splitter.payInvoice(INVOICE_ID);
    }

    function test_payUnknownInvoiceReverts() public {
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvoiceNotFound.selector, INVOICE_ID));
        splitter.payInvoice(INVOICE_ID);
    }

    function test_createRejectsZeroInvoiceId() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.ZeroInvoiceId.selector);
        splitter.createInvoice(bytes32(0), AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_createRejectsZeroAmount() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.ZeroAmount.selector);
        splitter.createInvoice(INVOICE_ID, 0, recipients, bps, 0, bytes32(0));
    }

    function test_directSplitRejectsZeroAmount() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(payer);
        vm.expectRevert(ClearSplitBase.ZeroAmount.selector);
        splitter.directSplitPay(recipients, bps, 0, bytes32(0));
    }

    function test_rejectsEmptyRecipients() public {
        address[] memory recipients = new address[](0);
        uint16[] memory bps = new uint16[](0);
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.EmptyRecipients.selector);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_rejectsTooManyRecipients() public {
        address[] memory recipients = new address[](11);
        uint16[] memory bps = new uint16[](11);
        for (uint256 i = 0; i < 11; i++) {
            recipients[i] = address(uint160(i + 1));
            bps[i] = i == 10 ? 910 : 909;
        }
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.TooManyRecipients.selector, 11));
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_rejectsLengthMismatch() public {
        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;
        uint16[] memory bps = new uint16[](1);
        bps[0] = 10_000;
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.LengthMismatch.selector);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_rejectsZeroRecipient() public {
        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = address(0);
        uint16[] memory bps = new uint16[](2);
        bps[0] = 5000;
        bps[1] = 5000;
        vm.prank(creator);
        vm.expectRevert(ClearSplitBase.ZeroAddress.selector);
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_rejectsBpsSumNotTenThousand() public {
        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        bps[1] = 2999;
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ClearSplitBase.InvalidBpsSum.selector, 9999));
        splitter.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
    }

    function test_payRequiresAllowance() public {
        _createDefault();
        address broke = makeAddr("broke");
        usdc.mint(broke, AMOUNT);
        vm.prank(broke);
        vm.expectRevert();
        splitter.payInvoice(INVOICE_ID);
    }

    function test_tenRecipientSplitSettlesFully() public {
        address[] memory recipients = new address[](10);
        uint16[] memory bps = new uint16[](10);
        for (uint256 i = 0; i < 10; i++) {
            recipients[i] = address(uint160(0x1000 + i));
            bps[i] = 1000;
        }

        uint256 amount = 1_000_003;
        vm.prank(payer);
        splitter.directSplitPay(recipients, bps, amount, keccak256("ten"));

        uint256 settled;
        for (uint256 i = 0; i < 10; i++) {
            settled += usdc.balanceOf(recipients[i]);
        }
        assertEq(settled, amount);
        assertEq(usdc.balanceOf(address(splitter)), 0);
        // 1_000_003 * 1000 / 10000 = 100_000 for recipients 1-9; first receives the rest.
        assertEq(usdc.balanceOf(recipients[1]), 100_000);
        assertEq(usdc.balanceOf(recipients[0]), amount - 900_000);
    }

    function test_reentrancyOnPayInvoiceReverts() public {
        ReentrantUSDC token = new ReentrantUSDC();
        ClearSplitBase guarded = new ClearSplitBase(address(token));
        token.mint(payer, AMOUNT);
        vm.prank(payer);
        token.approve(address(guarded), type(uint256).max);

        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        vm.prank(creator);
        guarded.createInvoice(INVOICE_ID, AMOUNT, recipients, bps, 0, bytes32(0));
        token.armInvoice(guarded, INVOICE_ID);

        vm.prank(payer);
        vm.expectRevert();
        guarded.payInvoice(INVOICE_ID);
    }

    function test_reentrancyOnDirectSplitPayReverts() public {
        ReentrantUSDC token = new ReentrantUSDC();
        ClearSplitBase guarded = new ClearSplitBase(address(token));
        token.mint(payer, AMOUNT * 2);
        vm.prank(payer);
        token.approve(address(guarded), type(uint256).max);

        (address[] memory recipients, uint16[] memory bps) = _twoWay();
        token.armDirect(guarded, recipients, bps, AMOUNT);

        vm.prank(payer);
        vm.expectRevert();
        guarded.directSplitPay(recipients, bps, AMOUNT, keccak256("direct"));
    }

    function test_safeErc20RejectsFalseReturningToken() public {
        FalseReturningUSDC token = new FalseReturningUSDC();
        ClearSplitBase guarded = new ClearSplitBase(address(token));
        (address[] memory recipients, uint16[] memory bps) = _twoWay();

        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        guarded.directSplitPay(recipients, bps, AMOUNT, bytes32(0));
    }

    function testFuzz_splitAlwaysConservesAmount(uint256 amount, uint16 rawA, uint16 rawB) public {
        amount = bound(amount, 1, 50_000_000);
        uint16 bpsA = uint16(bound(rawA, 1, 9999));
        uint16 bpsB = uint16(10_000 - bpsA);
        rawB; // silence unused warning while keeping the fuzz signature expressive

        usdc.mint(payer, amount);
        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;
        uint16[] memory bps = new uint16[](2);
        bps[0] = bpsA;
        bps[1] = bpsB;

        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);

        vm.prank(payer);
        splitter.directSplitPay(recipients, bps, amount, keccak256(abi.encode(amount, bpsA)));

        uint256 aliceGain = usdc.balanceOf(alice) - aliceBefore;
        uint256 bobGain = usdc.balanceOf(bob) - bobBefore;
        assertEq(aliceGain + bobGain, amount);
        assertEq(bobGain, (amount * bpsB) / 10_000);
        assertEq(aliceGain, amount - bobGain);
        assertEq(usdc.balanceOf(address(splitter)), 0);
    }
}
