-- Development seed: invented test accounts only. The password hashes are NOT stored here; create accounts through the API (tools/seed_dev.mjs).
INSERT INTO shop_items(id, name, price_soft, price_premium) VALUES
 ('skin.aurelia.dawn', 'Aurelia Dawn outfit', 800, NULL), ('trail.ember', 'Ember parachute trail', 400, NULL), ('banner.first_light', 'First Light banner', NULL, 100)
ON CONFLICT DO NOTHING;
