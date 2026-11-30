-- Print agents report the printers installed on their computer; a printer may be one of those (connection local://<name>).
ALTER TABLE devices ADD COLUMN installed_printers jsonb NOT NULL DEFAULT '[]';
ALTER TABLE printers ADD COLUMN agent_device_id bigint REFERENCES devices(id);
