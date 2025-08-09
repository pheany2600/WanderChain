import { describe, it, expect, beforeEach } from "vitest";

interface Review {
  reviewer: string;
  businessId: bigint;
  content: string;
  rating: bigint;
  timestamp: bigint;
  verified: boolean;
  edited: boolean;
  editTimestamp: bigint | null;
}

interface ReviewEvent {
  eventType: string;
  initiator: string;
  timestamp: bigint;
  details: string;
}

const mockReviewContract = {
  admin: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  paused: false,
  reviewCounter: 0n,
  eventCounter: 0n,
  reviews: new Map<string, Review>(),
  reviewEvents: new Map<string, ReviewEvent>(),

  isAdmin(caller: string): boolean {
    return caller === this.admin;
  },

  setPaused(caller: string, pause: boolean): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    this.paused = pause;
    return { value: pause };
  },

  submitReview(caller: string, businessId: bigint, content: string, rating: bigint): { value: bigint } | { error: number } {
    if (this.paused) return { error: 104 };
    if (businessId <= 0n) return { error: 105 };
    if (content.length > 500) return { error: 106 };
    if (rating < 1n || rating > 5n) return { error: 101 };
    const reviewId = this.reviewCounter + 1n;
    const timestamp = BigInt(Date.now());
    this.reviews.set(reviewId.toString(), {
      reviewer: caller,
      businessId,
      content,
      rating,
      timestamp,
      verified: false,
      edited: false,
      editTimestamp: null,
    });
    this.reviewEvents.set(`${reviewId}-${this.eventCounter}`, {
      eventType: "SUBMISSION",
      initiator: caller,
      timestamp,
      details: content,
    });
    this.eventCounter += 1n;
    this.reviewCounter = reviewId;
    return { value: reviewId };
  },

  editReview(caller: string, reviewId: bigint, newContent: string, newRating: bigint): { value: boolean } | { error: number } {
    if (this.paused) return { error: 104 };
    if (newContent.length > 500) return { error: 106 };
    if (newRating < 1n || newRating > 5n) return { error: 101 };
    const review = this.reviews.get(reviewId.toString());
    if (!review) return { error: 102 };
    if (review.reviewer !== caller) return { error: 107 };
    if (review.verified) return { error: 103 };
    const timestamp = BigInt(Date.now());
    this.reviews.set(reviewId.toString(), {
      ...review,
      content: newContent,
      rating: newRating,
      edited: true,
      editTimestamp: timestamp,
    });
    this.reviewEvents.set(`${reviewId}-${this.eventCounter}`, {
      eventType: "EDIT",
      initiator: caller,
      timestamp,
      details: newContent,
    });
    this.eventCounter += 1n;
    return { value: true };
  },

  setReviewVerified(caller: string, reviewId: bigint): { value: boolean } | { error: number } {
    if (!this.isAdmin(caller)) return { error: 100 };
    const review = this.reviews.get(reviewId.toString());
    if (!review) return { error: 102 };
    if (review.verified) return { error: 103 };
    this.reviews.set(reviewId.toString(), { ...review, verified: true });
    return { value: true };
  },

  getReview(reviewId: bigint): { value: Review } | { error: number } {
    const review = this.reviews.get(reviewId.toString());
    if (!review) return { error: 102 };
    return { value: review };
  },
};

describe("WanderChain Review Contract", () => {
  beforeEach(() => {
    mockReviewContract.admin = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM";
    mockReviewContract.paused = false;
    mockReviewContract.reviewCounter = 0n;
    mockReviewContract.eventCounter = 0n;
    mockReviewContract.reviews = new Map();
    mockReviewContract.reviewEvents = new Map();
  });

  it("should submit a review successfully", () => {
    const result = mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    expect(result).toEqual({ value: 1n });
    const review = mockReviewContract.reviews.get("1");
    expect(review).toEqual({
      reviewer: "ST2CY5...",
      businessId: 1n,
      content: "Great hotel experience!",
      rating: 5n,
      timestamp: expect.any(BigInt),
      verified: false,
      edited: false,
      editTimestamp: null,
    });
    const event = mockReviewContract.reviewEvents.get("1-0");
    expect(event).toEqual({
      eventType: "SUBMISSION",
      initiator: "ST2CY5...",
      timestamp: expect.any(BigInt),
      details: "Great hotel experience!",
    });
  });

  it("should prevent submitting review with invalid rating", () => {
    const result = mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      6n
    );
    expect(result).toEqual({ error: 101 });
  });

  it("should prevent submitting review with invalid business ID", () => {
    const result = mockReviewContract.submitReview(
      "ST2CY5...",
      0n,
      "Great hotel experience!",
      5n
    );
    expect(result).toEqual({ error: 105 });
  });

  it("should prevent submitting review when paused", () => {
    mockReviewContract.setPaused(mockReviewContract.admin, true);
    const result = mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    expect(result).toEqual({ error: 104 });
  });

  it("should edit a review successfully", () => {
    mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    const result = mockReviewContract.editReview(
      "ST2CY5...",
      1n,
      "Updated: Even better!",
      4n
    );
    expect(result).toEqual({ value: true });
    const review = mockReviewContract.reviews.get("1");
    expect(review).toEqual({
      reviewer: "ST2CY5...",
      businessId: 1n,
      content: "Updated: Even better!",
      rating: 4n,
      timestamp: expect.any(BigInt),
      verified: false,
      edited: true,
      editTimestamp: expect.any(BigInt),
    });
  });

  it("should prevent editing non-existent review", () => {
    const result = mockReviewContract.editReview(
      "ST2CY5...",
      1n,
      "Updated review",
      4n
    );
    expect(result).toEqual({ error: 102 });
  });

  it("should prevent editing by non-reviewer", () => {
    mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    const result = mockReviewContract.editReview(
      "ST3NB...",
      1n,
      "Updated review",
      4n
    );
    expect(result).toEqual({ error: 107 });
  });

  it("should set review as verified by admin", () => {
    mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    const result = mockReviewContract.setReviewVerified(mockReviewContract.admin, 1n);
    expect(result).toEqual({ value: true });
    const review = mockReviewContract.reviews.get("1");
    expect(review?.verified).toBe(true);
  });

  it("should prevent non-admin from setting review verified", () => {
    mockReviewContract.submitReview(
      "ST2CY5...",
      1n,
      "Great hotel experience!",
      5n
    );
    const result = mockReviewContract.setReviewVerified("ST3NB...", 1n);
    expect(result).toEqual({ error: 100 });
  });
});