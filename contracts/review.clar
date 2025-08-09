;; WanderChain Review Contract
;; Clarity v2
;; Manages submission, storage, editing, and retrieval of travel reviews

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-RATING u101)
(define-constant ERR-REVIEW-NOT-FOUND u102)
(define-constant ERR-ALREADY-VERIFIED u103)
(define-constant ERR-PAUSED u104)
(define-constant ERR-INVALID-BUSINESS-ID u105)
(define-constant ERR-INVALID-CONTENT u106)
(define-constant ERR-NOT-REVIEWER u107)

;; Contract metadata
(define-constant CONTRACT-NAME "WanderChain Review Contract")
(define-constant MAX-CONTENT-LENGTH u500) ;; Max length for review content
(define-constant MIN-RATING u1)
(define-constant MAX-RATING u5)

;; Admin and contract state
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var review-counter uint u0)

;; Review data structure
(define-map reviews
  { review-id: uint }
  {
    reviewer: principal,
    business-id: uint,
    content: (string-utf8 500),
    rating: uint,
    timestamp: uint,
    verified: bool,
    edited: bool,
    edit-timestamp: (optional uint)
  }
)

;; Event log for review submissions and updates
(define-map review-events
  { review-id: uint, event-index: uint }
  {
    event-type: (string-ascii 20),
    initiator: principal,
    timestamp: uint,
    details: (string-utf8 200)
  }
)

(define-data-var event-counter uint u0)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: validate rating
(define-private (is-valid-rating (rating uint))
  (and (>= rating MIN-RATING) (<= rating MAX-RATING))
)

;; Private helper: validate content length
(define-private (is-valid-content (content (string-utf8 500)))
  (<= (len content) MAX-CONTENT-LENGTH)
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

;; Pause/unpause the contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (ok pause)
  )
)

;; Submit a new review
(define-public (submit-review (business-id uint) (content (string-utf8 500)) (rating uint))
  (begin
    (ensure-not-paused)
    (asserts! (> business-id u0) (err ERR-INVALID-BUSINESS-ID))
    (asserts! (is-valid-content content) (err ERR-INVALID-CONTENT))
    (asserts! (is-valid-rating rating) (err ERR-INVALID-RATING))
    (let
      (
        (new-review-id (+ (var-get review-counter) u1))
        (current-time (unwrap-panic (get-block-info? time u0)))
      )
      (map-set reviews
        { review-id: new-review-id }
        {
          reviewer: tx-sender,
          business-id: business-id,
          content: content,
          rating: rating,
          timestamp: current-time,
          verified: false,
          edited: false,
          edit-timestamp: none
        }
      )
      (map-set review-events
        { review-id: new-review-id, event-index: (var-get event-counter) }
        {
          event-type: "SUBMISSION",
          initiator: tx-sender,
          timestamp: current-time,
          details: content
        }
      )
      (var-set event-counter (+ (var-get event-counter) u1))
      (var-set review-counter new-review-id)
      (ok new-review-id)
    )
  )
)

;; Edit an existing review
(define-public (edit-review (review-id uint) (new-content (string-utf8 500)) (new-rating uint))
  (begin
    (ensure-not-paused)
    (asserts! (is-valid-content new-content) (err ERR-INVALID-CONTENT))
    (asserts! (is-valid-rating new-rating) (err ERR-INVALID-RATING))
    (match (map-get? reviews { review-id: review-id })
      review
      (begin
        (asserts! (is-eq (get reviewer review) tx-sender) (err ERR-NOT-REVIEWER))
        (asserts! (not (get verified review)) (err ERR-ALREADY-VERIFIED))
        (let ((current-time (unwrap-panic (get-block-info? time u0))))
          (map-set reviews
            { review-id: review-id }
            {
              reviewer: (get reviewer review),
              business-id: (get business-id review),
              content: new-content,
              rating: new-rating,
              timestamp: (get timestamp review),
              verified: (get verified review),
              edited: true,
              edit-timestamp: (some current-time)
            }
          )
          (map-set review-events
            { review-id: review-id, event-index: (var-get event-counter) }
            {
              event-type: "EDIT",
              initiator: tx-sender,
              timestamp: current-time,
              details: new-content
            }
          )
          (var-set event-counter (+ (var-get event-counter) u1))
          (ok true)
        )
      )
      (err ERR-REVIEW-NOT-FOUND)
    )
  )
)

;; Mark review as verified (called by Verification Contract)
(define-public (set-review-verified (review-id uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (match (map-get? reviews { review-id: review-id })
      review
      (begin
        (asserts! (not (get verified review)) (err ERR-ALREADY-VERIFIED))
        (map-set reviews
          { review-id: review-id }
          {
            reviewer: (get reviewer review),
            business-id: (get business-id review),
            content: (get content review),
            rating: (get rating review),
            timestamp: (get timestamp review),
            verified: true,
            edited: (get edited review),
            edit-timestamp: (get edit-timestamp review)
          }
        )
        (ok true)
      )
      (err ERR-REVIEW-NOT-FOUND)
    )
  )
)

;; Read-only: get review details
(define-read-only (get-review (review-id uint))
  (match (map-get? reviews { review-id: review-id })
    review (ok review)
    (err ERR-REVIEW-NOT-FOUND)
  )
)

;; Read-only: get review event
(define-read-only (get-review-event (review-id uint) (event-index uint))
  (match (map-get? review-events { review-id: review-id, event-index: event-index })
    event (ok event)
    (err ERR-REVIEW-NOT-FOUND)
  )
)

;; Read-only: get review counter
(define-read-only (get-review-counter)
  (ok (var-get review-counter))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)