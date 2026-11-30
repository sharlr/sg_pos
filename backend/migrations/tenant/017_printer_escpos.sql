-- false = normal printer (A4 / PDF / office): the agent prints plain text through the OS driver instead of raw ESC/POS.
ALTER TABLE printers ADD COLUMN escpos boolean NOT NULL DEFAULT true;
