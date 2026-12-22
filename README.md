# DecentWork — Decentralized Freelance Marketplace

Trustless escrow for freelance work. Clients lock ETH on-chain; freelancers deliver; smart contract releases payment automatically.

## Stack

| Layer | Tech |
|-------|------|
| Smart Contract | Solidity 0.8.20, OpenZeppelin, Hardhat |
| Frontend | Next.js 15, TypeScript, Tailwind CSS, ethers.js v6 |
| Database | PostgreSQL (Prisma ORM) |
| Backend API | Rust, Actix-web 4, SQLx, Redis |
| File Storage | IPFS (Pinata) |
| Deploy | Vercel (frontend) + Railway (backend) |

## Monorepo Structure

```
decent-work/
├── contracts/          # Solidity escrow + Hardhat
│   ├── Escrow.sol
│   ├── hardhat.config.js
│   ├── scripts/deploy.js
│   └── test/Escrow.test.js
├── frontend/           # Next.js 15 App Router
│   ├── src/app/        # Pages + API routes
│   ├── src/lib/        # ethers.js + Prisma client
│   └── prisma/schema.prisma
└── backend/            # Rust Actix-web REST API
    └── src/
        ├── main.rs
        ├── routes/     # jobs, users, search
        └── cache.rs    # Redis cache helpers
```

## Escrow Flow

1. Client calls `createJob(cid, deadline)` → emits `JobCreated`
2. Client calls `fundJob(id)` with ETH value → locked in contract
3. Client calls `assignFreelancer(id, address)` after reviewing applicants
4. Freelancer calls `submitWork(id, deliverableCID)` → IPFS CID of deliverables
5. Client calls `releasePayment(id)` → 98% to freelancer, 2% to platform

**Re-entrancy protected:** Checks-Effects-Interactions pattern + OpenZeppelin `ReentrancyGuard`

## Quick Start

```bash
# 1. Contracts
cd contracts && npm install
npx hardhat node          # local blockchain
npx hardhat test          # run all tests
npx hardhat run scripts/deploy.js --network localhost

# 2. Frontend
cd frontend && npm install
cp .env.local.example .env.local   # fill DATABASE_URL, ESCROW_ADDRESS
npx prisma db push
npm run dev

# 3. Backend (Rust)
cd backend
cp .env.example .env               # fill DATABASE_URL, REDIS_URL
cargo run
```

## Security

- **CEI Pattern** — Checks before Effects before Interactions in every state-changing function
- **ReentrancyGuard** — OpenZeppelin protection on `releasePayment`, `refund`, `resolveDispute`
- **Platform fee** — 2% taken at release, not at deposit
- **Deadline enforcement** — refund only possible after `deadline` timestamp passes

## Tests

```
contracts/ — 8 Hardhat tests covering: create, fund, assign, submit, release, refund, re-entrancy, dispute
```
