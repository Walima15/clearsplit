// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {ClearSplitBase} from "../contracts/ClearSplitBase.sol";

/// @notice Mainnet deployment script for ClearSplitBase.
/// @dev Intentionally unused in this repository's default workflow.
///      Do NOT broadcast this script unless a human explicitly requests a Base Mainnet deploy.
/// Usage (manual, after review):
///   forge script script/DeployBaseMainnet.s.sol:DeployBaseMainnet \
///     --rpc-url https://mainnet.base.org --broadcast
contract DeployBaseMainnet is Script {
    address internal constant BASE_MAINNET_USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    uint256 internal constant BASE_MAINNET_CHAIN_ID = 8453;

    function run() external returns (ClearSplitBase splitter) {
        require(block.chainid == BASE_MAINNET_CHAIN_ID, "DeployBaseMainnet: wrong chain");

        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerKey);
        splitter = new ClearSplitBase(BASE_MAINNET_USDC);
        vm.stopBroadcast();

        console2.log("ClearSplitBase", address(splitter));
        console2.log("USDC", BASE_MAINNET_USDC);
        console2.log("chainId", block.chainid);
    }
}
