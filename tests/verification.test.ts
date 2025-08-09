import { describe, it, expect, beforeEach } from "vitest";

interface UserVerification {
  verified: boolean;
  lastVerification: bigint;
  attemptCount: bigint;
}

interface BookingVerification {
  user: string;
  verified: boolean;
  timestamp: bigint;
  oracle: string;
}

interface VerificationEvent {
  user: string;
  bookingId: bigint | null;
  eventType: string;
  timestamp: bigint;
  success: boolean;
}

const mockVerificationContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  oracle: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  eventCounter: 0n,
  userVerifications: new Map<string, UserVerification>(),
  bookingVerifications: new Map<string, BookingVerification>(),
  verificationEvents: new Map<string, VerificationEvent>(),
  COOLDOWN_PERIOD: 1440n,
  MAX_VERIFICATION_ATTEMPTS: 5n,

  isAdmin(caller: string): boolean {
    return caller === this.admin;
  },

  isOracle(caller: string): boolean {
    return caller === this.oracle;
  },

  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 200 };
    this.paused = pause;
    return { value: pause };
  },

  setOracle(caller: string, newOracle: string): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 200 };
    if (newOracle === "SP000000000000000000002Q6VF78") return { error: 205 };
    this.oracle = newOracle;
    return { value: true };
  },

  verifyUser(caller: string, user: string): { value: boolean } | { error: number } {
    if (this.paused) return { error: 203 };
    if (!this.isOracle(caller)) return { error: 200 };
    if (user === "SP000000000000000000002Q6VF78") return { error: 200 };
    const userData = this.userVerifications.get(user) || { verified: false, lastVerification: 0n, attemptCount: 0n };
    if (userData.attemptCount >= this.MAX_VERIFICATION_ATTEMPTS) return { error: 201 };
    const currentTime = BigInt(Date.now());
    if (userData.lastVerification !== 0n && currentTime - userData.lastVerification < this.COOLDOWN_PERIOD) {
      return { error: 202 };
    }
    this.userVerifications.set(user, {
      verified: true,
      lastVerification: currentTime,
      attemptCount: userData.attemptCount + 1n,
    });
    this.verificationEvents.set(this.eventCounter.toString(), {
      user,
      bookingId: null,
      eventType: "USER_VERIFICATION",
      timestamp: currentTime,
      success: true,
    });
    this.eventCounter += 1n;
    return { value: true };
  },

  verifyBooking(caller: string, bookingId: bigint, user: string): { value: boolean } | { error: number } {
    if (this.paused) return { error: 203 };
    if (!this.isOracle(caller)) return { error: 200 };
    if (bookingId <= 0n) return { error: 204 };
    if (user === "SP000000000000000000002Q6VF78") return { error: 200 };
    const userData = this.userVerifications.get(user);
    if (!userData || !userData.verified) return { error: 200 };
    const booking = this.bookingVerifications.get(bookingId.toString());
    if (booking && booking.verified) return { error: 201 };
    const currentTime = BigInt(Date.now());
    this.bookingVerifications.set(bookingId.toString(), {
      user,
      verified: true,
      timestamp: currentTime,
      oracle: caller,
    });
    this.verificationEvents.set(this.eventCounter.toString(), {
      user,
      bookingId,
      eventType: "BOOKING_VERIFICATION",
      timestamp: currentTime,
      success: true,
    });
    this.eventCounter += 1n;
    return { value: true };
  },

  isVerified(user: string, bookingId: bigint): { value: boolean } {
    const userData = this.userVerifications.get(user) || { verified: false, lastVerification: 0n, attemptCount: 0n };
    const bookingData = this.bookingVerifications.get(bookingId.toString()) || {
      user,
      verified: false,
      timestamp: 0n,
      oracle: user,
    };
    return { value: userData.verified && bookingData.verified };
  },
};

describe("WanderChain Verification Contract", () => {
  beforeEach(() => {
    mockVerificationContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockVerificationContract.oracle = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockVerificationContract.paused = false;
    mockVerificationContract.eventCounter = 0n;
    mockVerificationContract.userVerifications = new Map();
    mockVerificationContract.bookingVerifications = new Map();
    mockVerificationContract.verificationEvents = new Map();
  });

  it("should verify a user successfully", () => {
    const result = mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    expect(result).toEqual({ value: true });
    const userData = mockVerificationContract.userVerifications.get("ST2CY5...");
    expect(userData).toEqual({
      verified: true,
      lastVerification: expect.any(BigInt),
      attemptCount: 1n,
    });
    const event = mockVerificationContract.verificationEvents.get("0");
    expect(event).toEqual({
      user: "ST2CY5...",
      bookingId: null,
      eventType: "USER_VERIFICATION",
      timestamp: expect.any(BigInt),
      success: true,
    });
  });

  it("should prevent non-oracle from verifying user", () => {
    const result = mockVerificationContract.verifyUser("ST3NB...", "ST2CY5...");
    expect(result).toEqual({ error: 200 });
  });

  it("should prevent verifying user during cooldown", () => {
    mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    const userData = mockVerificationContract.userVerifications.get("ST2CY5...");
    if (userData) {
      userData.lastVerification = BigInt(Date.now()) - 100n; // Simulate recent verification
      mockVerificationContract.userVerifications.set("ST2CY5...", userData);
    }
    const result = mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    expect(result).toEqual({ error: 202 });
  });

  it("should verify a booking successfully", () => {
    mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    const result = mockVerificationContract.verifyBooking(mockVerificationContract.oracle, 1n, "ST2CY5...");
    expect(result).toEqual({ value: true });
    const booking = mockVerificationContract.bookingVerifications.get("1");
    expect(booking).toEqual({
      user: "ST2CY5...",
      verified: true,
      timestamp: expect.any(BigInt),
      oracle: mockVerificationContract.oracle,
    });
  });

  it("should prevent verifying booking for unverified user", () => {
    const result = mockVerificationContract.verifyBooking(mockVerificationContract.oracle, 1n, "ST2CY5...");
    expect(result).toEqual({ error: 200 });
  });

  it("should prevent verifying already verified booking", () => {
    mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    mockVerificationContract.verifyBooking(mockVerificationContract.oracle, 1n, "ST2CY5...");
    const result = mockVerificationContract.verifyBooking(mockVerificationContract.oracle, 1n, "ST2CY5...");
    expect(result).toEqual({ error: 201 });
  });

  it("should return correct verification status", () => {
    mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    mockVerificationContract.verifyBooking(mockVerificationContract.oracle, 1n, "ST2CY5...");
    const result = mockVerificationContract.isVerified("ST2CY5...", 1n);
    expect(result).toEqual({ value: true });
  });

  it("should prevent actions when paused", () => {
    mockVerificationContract.setPaused(mockVerificationContract.admin, true);
    const result = mockVerificationContract.verifyUser(mockVerificationContract.oracle, "ST2CY5...");
    expect(result).toEqual({ error: 203 });
  });
});