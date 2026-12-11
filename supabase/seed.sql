-- ============================================================================
-- OoruNodi Phase 2 Safe Seed Data
-- Includes ONLY Karnataka geographical foundations, 8 approved service categories,
-- bilingual language configuration, and public phase flags.
-- Never seeds fake businesses, reviews, payments, or admin credentials.
-- ============================================================================

INSERT INTO public.supported_languages (code, name, native_name, is_default, is_active)
VALUES
    ('en', 'English', 'English', TRUE, TRUE),
    ('kn', 'Kannada', 'ಕನ್ನಡ', FALSE, TRUE)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    native_name = EXCLUDED.native_name,
    is_active = EXCLUDED.is_active;

INSERT INTO public.platform_feature_flags (feature_key, is_enabled, phase_target, description)
VALUES
    ('auth_supabase', TRUE, 'phase_2', 'Supabase authentication and role portals'),
    ('cloudinary_media', TRUE, 'phase_2', 'Cloudinary image and private document storage'),
    ('business_onboarding_workflow', FALSE, 'phase_4', 'Full business verification submission workflow'),
    ('service_publishing', FALSE, 'phase_5', 'Category-specific service creation forms'),
    ('booking_and_razorpay', FALSE, 'phase_3', 'Booking engine and Razorpay checkout'),
    ('ai_trip_planner', FALSE, 'phase_4', 'Gemini AI travel assistant')
ON CONFLICT (feature_key) DO UPDATE SET
    phase_target = EXCLUDED.phase_target,
    description = EXCLUDED.description;

INSERT INTO public.platform_settings (setting_key, setting_value, description, is_public)
VALUES
    ('portal_identity', '{"name": "OoruNodi", "kannada_name": "ಊರು ನೋಡಿ", "tagline": "Explore Local. Discover More.", "initial_scope": "Karnataka, India"}'::jsonb, 'Public portal branding identity', TRUE),
    ('upload_limits_mb', '{"profile_image": 5, "service_image": 10, "verification_document": 10}'::jsonb, 'Configured media upload size limits in MB', TRUE)
ON CONFLICT (setting_key) DO UPDATE SET
    setting_value = EXCLUDED.setting_value,
    description = EXCLUDED.description;

-- Seed Karnataka State
INSERT INTO public.states (code, name, name_kn, country, is_active)
VALUES ('KA', 'Karnataka', 'ಕರ್ನಾಟಕ', 'India', TRUE)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    name_kn = EXCLUDED.name_kn;

-- Seed Key Karnataka Tourism Districts (Expandable in Phase 3+)
WITH ka AS (
    SELECT id FROM public.states WHERE code = 'KA' LIMIT 1
)
INSERT INTO public.districts (state_id, code, name, name_kn, region, is_active)
SELECT ka.id, d.code, d.name, d.name_kn, d.region, TRUE
FROM ka
CROSS JOIN (
    VALUES
        ('KA-BLR', 'Bengaluru Urban', 'ಬೆಂಗಳೂರು ನಗರ', 'Old Mysuru & Capital'),
        ('KA-MYS', 'Mysuru', 'ಮೈಸೂರು', 'Old Mysuru'),
        ('KA-KDG', 'Kodagu', 'ಕೊಡಗು', 'Western Ghats & Malnad'),
        ('KA-CKM', 'Chikkamagaluru', 'ಚಿಕ್ಕಮಗಳೂರು', 'Western Ghats & Malnad'),
        ('KA-UDP', 'Udupi', 'ಉಡುಪಿ', 'Karavali Coast'),
        ('KA-UTK', 'Uttara Kannada', 'ಉತ್ತರ ಕನ್ನಡ', 'Karavali & Sahyadri'),
        ('KA-VJN', 'Vijayanagara', 'ವಿಜಯನಗರ', 'Kalyana Karnataka Heritage'),
        ('KA-BGK', 'Bagalkot', 'ಬಾಗಲಕೋಟೆ', 'Kittur Karnataka Heritage')
) AS d(code, name, name_kn, region)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    name_kn = EXCLUDED.name_kn,
    region = EXCLUDED.region;

-- Seed the 8 Approved Service Categories
INSERT INTO public.business_categories (slug, name, name_kn, description, icon_name, display_order, is_active)
VALUES
    ('accommodation', 'Accommodation', 'ವಸತಿ ಸೌಲಭ್ಯಗಳು', 'Homestays, heritage resorts, eco-lodges, and boutique stays across Karnataka.', 'BedDouble', 1, TRUE),
    ('tourist-guides', 'Tourist Guides', 'ಪ್ರವಾಸಿ ಮಾರ್ಗದರ್ಶಿಗಳು', 'Verified local storytellers, heritage historians, and multilingual regional guides.', 'Compass', 2, TRUE),
    ('cultural-activities', 'Cultural Activities', 'ಸಾಂಸ್ಕೃತಿಕ ಚಟುವಟಿಕೆಗಳು', 'Yakshagana performances, classical music evenings, temple walks, and folk arts.', 'Theater', 3, TRUE),
    ('local-food', 'Local Food', 'ಸ್ಥಳೀಯ ಆಹಾರ', 'Authentic Malnad, Udupi, North Karnataka, and Kodava culinary experiences.', 'UtensilsCrossed', 4, TRUE),
    ('adventure-tourism', 'Adventure Tourism', 'ಸಾಹಸ ಪ್ರವಾಸೋದ್ಯಮ', 'Western Ghats treks, river rafting in Dandeli, coastal kayaking, and wildlife trails.', 'Mountain', 5, TRUE),
    ('transportation', 'Transportation', 'ಸಾರಿಗೆ ಸೇವೆಗಳು', 'Trusted local cabs, inter-district tour vehicles, and coastal ferry connections.', 'Car', 6, TRUE),
    ('handicrafts', 'Handicrafts', 'ಕರಕುಶಲ ವಸ್ತುಗಳು', 'Channapatna wooden toys, Mysore silk, Bidriware, Ilkal sarees, and sandalwood art.', 'Palette', 7, TRUE),
    ('rural-tourism', 'Rural Tourism', 'ಗ್ರಾಮೀಣ ಪ್ರವಾಸೋದ್ಯಮ', 'Coffee estate trails, farm stays, village crafts, and sustainable agro-tourism.', 'Trees', 8, TRUE)
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    name_kn = EXCLUDED.name_kn,
    description = EXCLUDED.description,
    icon_name = EXCLUDED.icon_name,
    display_order = EXCLUDED.display_order;
