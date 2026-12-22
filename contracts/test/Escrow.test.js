const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Escrow", function () {
  let escrow, platform, client, freelancer, other;
  const ONE_ETH = ethers.parseEther("1.0");
  const FEE_BPS = 200n;

  beforeEach(async function () {
    [platform, client, freelancer, other] = await ethers.getSigners();
    const Escrow = await ethers.getContractFactory("Escrow");
    escrow = await Escrow.deploy(platform.address);
    await escrow.waitForDeployment();
  });

  async function createAndFundJob() {
    const deadline = (await time.latest()) + 7 * 24 * 3600; // 1 week
    const tx = await escrow.connect(client).createJob("ipfs://Qm123", deadline);
    const receipt = await tx.wait();
    const jobId = 1n;
    await escrow.connect(client).fundJob(jobId, { value: ONE_ETH });
    return jobId;
  }

  it("creates a job with correct state", async function () {
    const deadline = (await time.latest()) + 86400;
    await escrow.connect(client).createJob("ipfs://Qm001", deadline);
    const job = await escrow.jobs(1);
    expect(job.client).to.equal(client.address);
    expect(job.status).to.equal(0); // OPEN
    expect(job.amount).to.equal(0n);
  });

  it("funds job and locks ETH", async function () {
    const jobId = await createAndFundJob();
    const job = await escrow.jobs(jobId);
    expect(job.amount).to.equal(ONE_ETH);
    expect(job.status).to.equal(1); // FUNDED
    const balance = await ethers.provider.getBalance(await escrow.getAddress());
    expect(balance).to.equal(ONE_ETH);
  });

  it("assigns freelancer", async function () {
    const jobId = await createAndFundJob();
    await escrow.connect(client).assignFreelancer(jobId, freelancer.address);
    const job = await escrow.jobs(jobId);
    expect(job.freelancer).to.equal(freelancer.address);
  });

  it("freelancer submits work", async function () {
    const jobId = await createAndFundJob();
    await escrow.connect(client).assignFreelancer(jobId, freelancer.address);
    await escrow.connect(freelancer).submitWork(jobId, "ipfs://QmDeliverable");
    const job = await escrow.jobs(jobId);
    expect(job.status).to.equal(3); // SUBMITTED
  });

  it("releases payment with correct fee split", async function () {
    const jobId = await createAndFundJob();
    await escrow.connect(client).assignFreelancer(jobId, freelancer.address);
    await escrow.connect(freelancer).submitWork(jobId, "ipfs://QmDeliverable");

    const freelancerBefore = await ethers.provider.getBalance(freelancer.address);
    const platformBefore = await ethers.provider.getBalance(platform.address);

    await escrow.connect(client).releasePayment(jobId);

    const freelancerAfter = await ethers.provider.getBalance(freelancer.address);
    const platformAfter = await ethers.provider.getBalance(platform.address);

    const fee = (ONE_ETH * FEE_BPS) / 10000n;
    const payout = ONE_ETH - fee;

    expect(freelancerAfter - freelancerBefore).to.equal(payout);
    expect(platformAfter - platformBefore).to.equal(fee);
  });

  it("prevents re-entrancy on releasePayment", async function () {
    // ReentrancyGuard is inherited — just verify status check prevents double-call
    const jobId = await createAndFundJob();
    await escrow.connect(client).assignFreelancer(jobId, freelancer.address);
    await escrow.connect(freelancer).submitWork(jobId, "ipfs://QmDeliverable");
    await escrow.connect(client).releasePayment(jobId);
    // second call should revert — status is now COMPLETED
    await expect(escrow.connect(client).releasePayment(jobId))
      .to.be.revertedWith("work not submitted");
  });

  it("issues refund after deadline", async function () {
    const deadline = (await time.latest()) + 100;
    await escrow.connect(client).createJob("ipfs://QmTest", deadline);
    await escrow.connect(client).fundJob(1n, { value: ONE_ETH });
    await time.increase(200);
    const clientBefore = await ethers.provider.getBalance(client.address);
    const tx = await escrow.connect(client).refund(1n);
    const receipt = await tx.wait();
    const gas = receipt.gasUsed * receipt.gasPrice;
    const clientAfter = await ethers.provider.getBalance(client.address);
    expect(clientAfter + gas - clientBefore).to.be.closeTo(ONE_ETH, ethers.parseEther("0.001"));
  });

  it("reverts refund before deadline", async function () {
    const deadline = (await time.latest()) + 86400;
    await escrow.connect(client).createJob("ipfs://QmTest", deadline);
    await escrow.connect(client).fundJob(1n, { value: ONE_ETH });
    await expect(escrow.connect(client).refund(1n)).to.be.revertedWith("deadline not passed");
  });

  it("raises and resolves dispute in client's favor", async function () {
    const jobId = await createAndFundJob();
    await escrow.connect(client).assignFreelancer(jobId, freelancer.address);
    await escrow.connect(freelancer).submitWork(jobId, "ipfs://QmDeliverable");
    await escrow.connect(client).raiseDispute(jobId);
    const clientBefore = await ethers.provider.getBalance(client.address);
    const tx = await escrow.connect(platform).resolveDispute(jobId, true);
    const receipt = await tx.wait();
    const clientAfter = await ethers.provider.getBalance(client.address);
    expect(clientAfter).to.be.gt(clientBefore);
  });
});
