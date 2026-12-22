const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");

  const platformWallet = process.env.PLATFORM_WALLET || deployer.address;

  const Escrow = await ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy(platformWallet);
  await escrow.waitForDeployment();

  const addr = await escrow.getAddress();
  console.log("Escrow deployed to:", addr);
  console.log("Platform wallet:", platformWallet);
  console.log("\nAdd to .env.local:");
  console.log(`NEXT_PUBLIC_ESCROW_ADDRESS=${addr}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
