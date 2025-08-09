;; WanderChain Verification Contract
;; Clarity v2
;; Verifies user identity and booking eligibility for review submission

(define-constant ERR-NOT-AUTHORIZED u200)
(define-constant ERR-ALREADY-VERIFIED u201)
(define-constant ERR-COOLDOWN-ACTIVE u202)
(define-constant ERR-PAUSED u203)
(define-constant ERR-INVALID-BOOKING-ID u204)
(define-constant ERR-INVALID-ORACLE u205)

;; Contract metadata
(define-constant CONTRACT-NAME "WanderChain Verification Contract")
(define-constant COOLDOWN-PERIOD u1440) ;; ~1 day in blocks (assuming 1 block ~ 1 minute)
(define-constant MAX-VERIFICATION-ATTEMPTS u5)

;; Admin and contract state
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var oracle principal tx-sender) ;; Oracle for off-chain data

;; Verification data
(define-map user-verifications
  { user: principal }
  {
    verified: bool,
    last-verification: uint,
    attempt-count: uint
  }
)

(define-map booking-verifications
  { booking-id: uint }
  {
    user: principal,
    verified: bool,
    timestamp: uint,
    oracle: principal
  }
)

;; Verification event log
(define-map verification-events
  { event-id: uint }
  {
    user: principal,
    booking-id: (optional uint),
    event-type: (string-ascii 20),
    timestamp: uint,
    success: bool
  }
)

(define-data-var event-counter uint u0)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: is-oracle
(define-private (is-oracle)
  (is-eq tx-sender (var-get oracle))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: check cooldown
(define-private (is-cooldown-expired (user principal))
  (let
    (
      (user-data (default-to { verified: false, last-verification: u0, attempt-count: u0 } (map-get? user-verifications { user: user })))
      (last-verification (get last-verification user-data))
      (current-time (unwrap-panic (get-block-info? time u0)))
    )
    (or (is-eq last-verification u0) (>= (- current-time last-verification) COOLDOWN-PERIOD))
  )
)

;; Transfer admin rights
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-admin 'SP000000000000000000002Q6VF78)) (err ERR-NOT-AUTHORIZED))
    (var-set admin new-admin)
    (ok true)
  )
)

;; Set oracle address
(define-public (set-oracle (new-oracle principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-oracle 'SP000000000000000000002Q6VF78)) (err ERR-INVALID-ORACLE))
    (var-set oracle new-oracle)
    (ok true)
  )
)

;; Pause/unpause the contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (ok pause)
  )
)

;; Verify user identity
(define-public (verify-user (user principal))
  (begin
    (ensure-not-paused)
    (asserts! (is-oracle) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq user 'SP000000000000000000002Q6VF78)) (err ERR-NOT-AUTHORIZED))
    (let
      (
        (user-data (default-to { verified: false, last-verification: u0, attempt-count: u0 } (map-get? user-verifications { user: user })))
        (current-time (unwrap-panic (get-block-info? time u0)))
      )
      (asserts! (is-cooldown-expired user) (err ERR-COOLDOWN-ACTIVE))
      (asserts! (< (get attempt-count user-data) MAX-VERIFICATION-ATTEMPTS) (err ERR-ALREADY-VERIFIED))
      (map-set user-verifications
        { user: user }
        {
          verified: true,
          last-verification: current-time,
          attempt-count: (+ (get attempt-count user-data) u1)
        }
      )
      (map-set verification-events
        { event-id: (var-get event-counter) }
        {
          user: user,
          booking-id: none,
          event-type: "USER_VERIFICATION",
          timestamp: current-time,
          success: true
        }
      )
      (var-set event-counter (+ (var-get event-counter) u1))
      (ok true)
    )
  )
)

;; Verify booking
(define-public (verify-booking (booking-id uint) (user principal))
  (begin
    (ensure-not-paused)
    (asserts! (is-oracle) (err ERR-NOT-AUTHORIZED))
    (asserts! (> booking-id u0) (err ERR-INVALID-BOOKING-ID))
    (asserts! (not (is-eq user 'SP000000000000000000002Q6VF78)) (err ERR-NOT-AUTHORIZED))
    (match (map-get? user-verifications { user: user })
      user-data
      (begin
        (asserts! (get verified user-data) (err ERR-NOT-AUTHORIZED))
        (match (map-get? booking-verifications { booking-id: booking-id })
          booking
          (asserts! (not (get verified booking)) (err ERR-ALREADY-VERIFIED))
          true
        )
        (let ((current-time (unwrap-panic (get-block-info? time u0))))
          (map-set booking-verifications
            { booking-id: booking-id }
            {
              user: user,
              verified: true,
              timestamp: current-time,
              oracle: tx-sender
            }
          )
          (map-set verification-events
            { event-id: (var-get event-counter) }
            {
              user: user,
              booking-id: (some booking-id),
              event-type: "BOOKING_VERIFICATION",
              timestamp: current-time,
              success: true
            }
          )
          (var-set event-counter (+ (var-get event-counter) u1))
          (ok true)
        )
      )
      (err ERR-NOT-AUTHORIZED)
    )
  )
)

;; Check if user and booking are verified
(define-read-only (is-verified (user principal) (booking-id uint))
  (let
    (
      (user-data (default-to { verified: false, last-verification: u0, attempt-count: u0 } (map-get? user-verifications { user: user })))
      (booking-data (default-to { user: user, verified: false, timestamp: u0, oracle: user } (map-get? booking-verifications { booking-id: booking-id })))
    )
    (ok (and (get verified user-data) (get verified booking-data)))
  )
)

;; Read-only: get user verification status
(define-read-only (get-user-verification (user principal))
  (ok (default-to { verified: false, last-verification: u0, attempt-count: u0 } (map-get? user-verifications { user: user })))
)

;; Read-only: get booking verification status
(define-read-only (get-booking-verification (booking-id uint))
  (match (map-get? booking-verifications { booking-id: booking-id })
    booking (ok booking)
    (err ERR-INVALID-BOOKING-ID)
  )
)

;; Read-only: get verification event
(define-read-only (get-verification-event (event-id uint))
  (match (map-get? verification-events { event-id: event-id })
    event (ok event)
    (err ERR-INVALID-BOOKING-ID)
  )
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: get oracle
(define-read-only (get-oracle)
  (ok (var-get oracle))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)