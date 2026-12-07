BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE services
    ADD CONSTRAINT valid_service_duration CHECK (duration_minutes > 0),
    ADD CONSTRAINT valid_service_price CHECK (price >= 0);

ALTER TABLE time_slots
    ADD CONSTRAINT valid_slot_time CHECK (end_time > start_time);

ALTER TABLE bookings
    ADD CONSTRAINT valid_booking_price CHECK (price_at_booking >= 0);

CREATE UNIQUE INDEX unique_active_booking
ON bookings (slot_id)
WHERE status IN ('PENDING', 'CONFIRMED');

ALTER TABLE time_slots
ADD CONSTRAINT no_overlapping_slots
EXCLUDE USING gist (
    service_id WITH =,
    tstzrange(start_time, end_time, '[)') WITH &&
)
WHERE (is_active = true);

COMMIT;
