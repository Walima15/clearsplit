// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {ClearSplitBase} from "../contracts/ClearSplitBase.sol";

/// @notice Deploy ClearSplitBase against canonical Base Sepolia USDC.
/// Usage:
///   forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
///     --rpc-url https://sepolia.base.org --broadcast
/// Requires PRIVATE_KEY in the environment. Does not deploy to Base Mainnet.
contract DeployBaseSepolia is Script {
    address internal constant BASE_SEPOLIA_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    uint256 internal constant BASE_SEPOLIA_CHAIN_ID = 84532;

    function run() external returns (ClearSplitBase splitter) {
        require(block.chainid == BASE_SEPOLIA_CHAIN_ID, "DeployBaseSepolia: wrong chain");

        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerKey);
        splitter = new ClearSplitBase(BASE_SEPOLIA_USDC);
        vm.stopBroadcast();

        console2.log("ClearSplitBase", address(splitter));
        console2.log("USDC", BASE_SEPOLIA_USDC);
        console2.log("chainId", block.chainid);
        console2.log("Set NEXT_PUBLIC_CLEARSPLIT_CONTRACT to the ClearSplitBase address.");
    }
}
