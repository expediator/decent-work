import { ethers, BrowserProvider, Contract, parseEther, formatEther } from "ethers";

const ESCROW_ABI = [
  "function createJob(string calldata _ipfsMetaCID, uint256 _deadline) external returns (uint256)",
  "function fundJob(uint256 id) external payable",
  "function assignFreelancer(uint256 id, address payable _freelancer) external",
  "function submitWork(uint256 id, string calldata _deliverableCID) external",
  "function releasePayment(uint256 id) external",
  "function refund(uint256 id) external",
  "function raiseDispute(uint256 id) external",
  "function jobs(uint256) external view returns (uint256 id, address client, address freelancer, uint256 amount, uint256 deadline, uint8 status, string ipfsMetaCID, uint256 createdAt)",
  "function jobCount() external view returns (uint256)",
  "function getClientJobs(address) external view returns (uint256[])",
  "function getFreelancerJobs(address) external view returns (uint256[])",
  "event JobCreated(uint256 indexed id, address indexed client, uint256 amount, string cid)",
  "event PaymentReleased(uint256 indexed id, address indexed freelancer, uint256 amount)",
];

const ESCROW_ADDRESS = process.env.NEXT_PUBLIC_ESCROW_ADDRESS!;

export type JobStatus = "OPEN" | "FUNDED" | "SUBMITTED" | "COMPLETED" | "DISPUTED" | "REFUNDED";
const STATUS_NAMES: JobStatus[] = ["OPEN", "FUNDED", "FUNDED", "SUBMITTED", "COMPLETED", "DISPUTED", "REFUNDED"];

export interface OnChainJob {
  id: bigint;
  client: string;
  freelancer: string;
  amountEth: string;
  deadline: Date;
  status: JobStatus;
  ipfsMetaCID: string;
  createdAt: Date;
}

async function getProvider(): Promise<BrowserProvider> {
  if (typeof window === "undefined" || !window.ethereum)
    throw new Error("MetaMask not installed");
  return new BrowserProvider(window.ethereum);
}

export async function connectWallet(): Promise<string> {
  const provider = await getProvider();
  const accounts = await provider.send("eth_requestAccounts", []);
  return accounts[0] as string;
}

export async function getEscrowContract(withSigner = false): Promise<Contract> {
  const provider = await getProvider();
  if (withSigner) {
    const signer = await provider.getSigner();
    return new Contract(ESCROW_ADDRESS, ESCROW_ABI, signer);
  }
  return new Contract(ESCROW_ADDRESS, ESCROW_ABI, provider);
}

export async function createJob(ipfsCid: string, deadlineTimestamp: number): Promise<string> {
  const contract = await getEscrowContract(true);
  const tx = await contract.createJob(ipfsCid, deadlineTimestamp);
  const receipt = await tx.wait();
  const event = receipt.logs
    .map((l: any) => { try { return contract.interface.parseLog(l); } catch { return null; } })
    .find((e: any) => e?.name === "JobCreated");
  return event?.args?.id?.toString() ?? "";
}

export async function fundJob(jobId: bigint, amountEth: string): Promise<void> {
  const contract = await getEscrowContract(true);
  const tx = await contract.fundJob(jobId, { value: parseEther(amountEth) });
  await tx.wait();
}

export async function releasePayment(jobId: bigint): Promise<void> {
  const contract = await getEscrowContract(true);
  const tx = await contract.releasePayment(jobId);
  await tx.wait();
}

export async function getJob(jobId: bigint): Promise<OnChainJob> {
  const contract = await getEscrowContract();
  const j = await contract.jobs(jobId);
  return {
    id: j.id,
    client: j.client,
    freelancer: j.freelancer,
    amountEth: formatEther(j.amount),
    deadline: new Date(Number(j.deadline) * 1000),
    status: STATUS_NAMES[Number(j.status)] ?? "OPEN",
    ipfsMetaCID: j.ipfsMetaCID,
    createdAt: new Date(Number(j.createdAt) * 1000),
  };
}

export async function getClientJobs(address: string): Promise<bigint[]> {
  const contract = await getEscrowContract();
  return contract.getClientJobs(address);
}
