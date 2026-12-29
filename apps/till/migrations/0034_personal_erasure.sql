-- Pending work only. Never interpret a receipt as completed erasure.
CREATE TABLE personal_erasure_requests (
  wallet TEXT PRIMARY KEY NOT NULL CHECK (
    length(wallet) = 42 AND substr(wallet, 1, 2) = '0x'
    AND length(trim(substr(wallet, 3), '0123456789abcdef')) = 0
  ),
  requested_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', requested_at) IS requested_at)
) STRICT;
