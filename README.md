# WanderChain

A blockchain-powered travel review platform that ensures transparent, tamper-proof reviews, incentivizes honest contributions with tokens, and fosters trust between travelers and businesses — all on-chain.

---

## Overview

WanderChain consists of four main smart contracts that together form a decentralized, transparent, and rewarding ecosystem for travel reviews:

1. **Review Contract** – Stores and manages travel reviews with immutable records.
2. **Verification Contract** – Verifies reviewer eligibility through booking and identity checks.
3. **Reward Contract** – Distributes WanderChain Tokens (WCT) to verified reviewers.
4. **Dispute Contract** – Handles disputes over reviews with transparent resolution.

---

## Features

- **Immutable travel reviews** stored on-chain for transparency  
- **Verified reviewer eligibility** to prevent fake reviews  
- **Token rewards** for submitting authentic reviews  
- **Dispute resolution** for fair handling of contested reviews  
- **Booking verification** via off-chain oracles (e.g., travel agency APIs)  
- **Transparent review history** accessible to all users  
- **Decentralized trust** eliminating centralized platform bias  

---

## Smart Contracts

### Review Contract
- Stores travel reviews with details (reviewer, business ID, rating, content)
- Ensures ratings are between 1-5 stars
- Emits events for review submissions
- Provides public access to review data

### Verification Contract
- Verifies user identity (via oracle or KYC integration)
- Confirms booking authenticity (e.g., via travel agency APIs)
- Marks reviews as verified for credibility
- Emits events for user and booking verifications

### Reward Contract
- Distributes WanderChain Tokens (WCT) to verified reviewers
- Allows admin to update reward amounts
- Tracks reward distribution history
- Integrates with ERC20-compatible token standards

### Dispute Contract
- Enables businesses or users to raise disputes over reviews
- Supports transparent resolution by platform admins
- Records dispute outcomes on-chain
- Ensures fair and auditable dispute processes

---

## Installation

1. Install [Clarinet CLI](https://docs.hiro.so/clarinet/getting-started) for Stacks blockchain development.
2. Clone this repository:
   ```bash
   git clone https://github.com/yourusername/wanderchain.git
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run tests:
   ```bash
   clarinet test
   ```
5. Deploy contracts to Stacks blockchain:
   ```bash
   clarinet deploy
   ```

---

## Usage

Each smart contract is designed to operate independently but integrates with others to create a seamless travel review ecosystem. Key functionalities include:

- **Submitting Reviews**: Travelers call the `submit-review` function in the Review Contract with a business ID, rating, and content.
- **Verifying Eligibility**: The Verification Contract confirms user identity and booking status via oracles.
- **Earning Rewards**: The Reward Contract automatically distributes WCT tokens to verified reviewers.
- **Resolving Disputes**: Businesses can raise disputes via the Dispute Contract, with resolutions recorded on-chain.

Refer to individual contract documentation in the `/contracts` folder for detailed function calls, parameters, and usage examples.

---

## License

MIT License