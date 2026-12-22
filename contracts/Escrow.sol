// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title DecentWork Escrow — trustless freelance payment escrow
/// @notice Client deposits ETH on job creation; released to freelancer on approval
contract Escrow is ReentrancyGuard {
    enum Status { OPEN, FUNDED, SUBMITTED, COMPLETED, DISPUTED, REFUNDED }

    struct Job {
        uint256 id;
        address payable client;
        address payable freelancer;
        uint256 amount;        // wei
        uint256 deadline;      // unix timestamp
        Status  status;
        string  ipfsMetaCID;   // IPFS CID for job description + deliverables
        uint256 createdAt;
    }

    uint256 public jobCount;
    uint256 public constant PLATFORM_FEE_BPS = 200; // 2%
    address payable public platformWallet;

    mapping(uint256 => Job) public jobs;
    mapping(address => uint256[]) public clientJobs;
    mapping(address => uint256[]) public freelancerJobs;

    event JobCreated(uint256 indexed id, address indexed client, uint256 amount, string cid);
    event JobFunded(uint256 indexed id, uint256 amount);
    event FreelancerAssigned(uint256 indexed id, address indexed freelancer);
    event WorkSubmitted(uint256 indexed id);
    event PaymentReleased(uint256 indexed id, address indexed freelancer, uint256 amount);
    event RefundIssued(uint256 indexed id, address indexed client, uint256 amount);
    event DisputeRaised(uint256 indexed id, address indexed by);

    modifier onlyClient(uint256 id) {
        require(msg.sender == jobs[id].client, "not client");
        _;
    }

    modifier onlyFreelancer(uint256 id) {
        require(msg.sender == jobs[id].freelancer, "not freelancer");
        _;
    }

    constructor(address payable _platformWallet) {
        platformWallet = _platformWallet;
    }

    /// @notice Create a new job posting (without funding yet)
    function createJob(
        string calldata _ipfsMetaCID,
        uint256 _deadline
    ) external returns (uint256 jobId) {
        require(_deadline > block.timestamp, "deadline in past");
        jobId = ++jobCount;
        jobs[jobId] = Job({
            id:            jobId,
            client:        payable(msg.sender),
            freelancer:    payable(address(0)),
            amount:        0,
            deadline:      _deadline,
            status:        Status.OPEN,
            ipfsMetaCID:   _ipfsMetaCID,
            createdAt:     block.timestamp
        });
        clientJobs[msg.sender].push(jobId);
        emit JobCreated(jobId, msg.sender, 0, _ipfsMetaCID);
    }

    /// @notice Fund an open job — amount locked in contract
    function fundJob(uint256 id) external payable onlyClient(id) nonReentrant {
        Job storage job = jobs[id];
        // CHECKS
        require(job.status == Status.OPEN, "not open");
        require(msg.value > 0, "must send ETH");
        // EFFECTS
        job.amount = msg.value;
        job.status = Status.FUNDED;
        // No INTERACTIONS (no external call)
        emit JobFunded(id, msg.value);
    }

    /// @notice Client assigns a freelancer after reviewing applicants
    function assignFreelancer(uint256 id, address payable _freelancer)
        external
        onlyClient(id)
    {
        Job storage job = jobs[id];
        require(job.status == Status.FUNDED, "not funded");
        require(_freelancer != address(0), "zero address");
        require(_freelancer != job.client, "client cannot be freelancer");
        // EFFECTS
        job.freelancer = _freelancer;
        freelancerJobs[_freelancer].push(id);
        emit FreelancerAssigned(id, _freelancer);
    }

    /// @notice Freelancer submits work (sets IPFS deliverable CID)
    function submitWork(uint256 id, string calldata _deliverableCID)
        external
        onlyFreelancer(id)
    {
        Job storage job = jobs[id];
        require(job.status == Status.FUNDED, "not in progress");
        // EFFECTS — update CID to deliverable
        job.ipfsMetaCID = _deliverableCID;
        job.status = Status.SUBMITTED;
        emit WorkSubmitted(id);
    }

    /// @notice Client approves work — releases payment to freelancer (CEI pattern)
    function releasePayment(uint256 id)
        external
        onlyClient(id)
        nonReentrant
    {
        Job storage job = jobs[id];
        // CHECKS
        require(job.status == Status.SUBMITTED, "work not submitted");
        uint256 amount = job.amount;
        address payable freelancer = job.freelancer;
        // EFFECTS first — prevent re-entrancy
        job.status    = Status.COMPLETED;
        job.amount    = 0;
        // INTERACTIONS last
        uint256 fee = (amount * PLATFORM_FEE_BPS) / 10000;
        uint256 payout = amount - fee;
        (bool ok1,) = freelancer.call{value: payout}("");
        require(ok1, "transfer to freelancer failed");
        (bool ok2,) = platformWallet.call{value: fee}("");
        require(ok2, "fee transfer failed");
        emit PaymentReleased(id, freelancer, payout);
    }

    /// @notice Client requests refund if deadline passed and work not submitted
    function refund(uint256 id) external onlyClient(id) nonReentrant {
        Job storage job = jobs[id];
        // CHECKS
        require(
            job.status == Status.FUNDED || job.status == Status.OPEN,
            "not refundable"
        );
        require(block.timestamp > job.deadline, "deadline not passed");
        uint256 amount = job.amount;
        // EFFECTS
        job.status = Status.REFUNDED;
        job.amount = 0;
        // INTERACTIONS
        if (amount > 0) {
            (bool ok,) = job.client.call{value: amount}("");
            require(ok, "refund failed");
        }
        emit RefundIssued(id, job.client, amount);
    }

    /// @notice Either party can raise a dispute (resolved off-chain via platform)
    function raiseDispute(uint256 id) external {
        Job storage job = jobs[id];
        require(
            msg.sender == job.client || msg.sender == job.freelancer,
            "not party"
        );
        require(job.status == Status.SUBMITTED || job.status == Status.FUNDED, "invalid state");
        job.status = Status.DISPUTED;
        emit DisputeRaised(id, msg.sender);
    }

    /// @notice Platform resolves dispute — sends funds to winner
    function resolveDispute(uint256 id, bool clientWins)
        external
        nonReentrant
    {
        require(msg.sender == platformWallet, "only platform");
        Job storage job = jobs[id];
        require(job.status == Status.DISPUTED, "not disputed");
        uint256 amount = job.amount;
        job.amount = 0;
        job.status = clientWins ? Status.REFUNDED : Status.COMPLETED;
        address payable recipient = clientWins ? job.client : job.freelancer;
        (bool ok,) = recipient.call{value: amount}("");
        require(ok, "resolution transfer failed");
    }

    function getClientJobs(address client) external view returns (uint256[] memory) {
        return clientJobs[client];
    }

    function getFreelancerJobs(address fl) external view returns (uint256[] memory) {
        return freelancerJobs[fl];
    }
}
