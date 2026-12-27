// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ClearSplitBase} from "../ClearSplitBase.sol";

/// @dev Minimal ERC-20 used only to prove ClearSplitBase rejects reentrant settlement.
contract ReentrantUSDC {
    string public constant name = "Reentrant USDC";
    string public constant symbol = "rUSDC";
    uint8 public constant decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    ClearSplitBase public splitter;
    bytes32 public invoiceId;
    bool public armed;
    bool public attackDirect;
    address[] private _recipients;
    uint16[] private _bps;
    uint256 private _amount;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function armInvoice(ClearSplitBase splitter_, bytes32 invoiceId_) external {
        splitter = splitter_;
        invoiceId = invoiceId_;
        attackDirect = false;
        armed = true;
    }

    function armDirect(
        ClearSplitBase splitter_,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint256 amount
    ) external {
        splitter = splitter_;
        _recipients = recipients;
        _bps = bps;
        _amount = amount;
        attackDirect = true;
        armed = true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - amount;
        }
        if (armed) {
            armed = false;
            if (attackDirect) {
                splitter.directSplitPay(_recipients, _bps, _amount, bytes32("reenter"));
            } else {
                splitter.payInvoice(invoiceId);
            }
        }
        _move(from, to, amount);
        return true;
    }

    function _move(address from, address to, uint256 amount) internal {
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
    }
}
