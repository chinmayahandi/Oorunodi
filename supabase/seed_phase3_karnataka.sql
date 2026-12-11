-- ============================================================================
-- OoruNodi Phase 3 Idempotent Karnataka Geographical & Cultural Seed Data
-- Uses verified public-domain/government geographical facts & OoruNodi
-- Cloudinary visuals. Never seeds fake businesses, reviews, or fabricated dates.
-- ============================================================================

-- 1. Ensure Karnataka state exists
INSERT INTO public.states (code, name, name_kn, country, is_active)
VALUES ('KA', 'Karnataka', 'ಕರ್ನಾಟಕ', 'India', TRUE)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    name_kn = EXCLUDED.name_kn;

-- 2. Seed all 31 official districts of Karnataka (idempotent upsert)
WITH ka AS (SELECT id FROM public.states WHERE code = 'KA' LIMIT 1)
INSERT INTO public.districts (
    state_id, code, slug, name, name_kn, region,
    overview, overview_kn, tourism_types,
    latitude, longitude, is_featured, is_active, source_reference
)
SELECT
    ka.id, d.code, d.slug, d.name, d.name_kn, d.region,
    d.overview, d.overview_kn, d.tourism_types,
    d.lat, d.lng, d.is_featured, TRUE,
    'Karnataka State Official District Directory & Karnataka Tourism'
FROM ka
CROSS JOIN (
    VALUES
        ('KA-MYS', 'mysuru', 'Mysuru', 'ಮೈಸೂರು', 'Old Mysuru', 'Cultural capital of Karnataka, renowned for royal heritage, Dasara celebrations, Mysuru silk, and sandalwood crafts.', 'ಕರ್ನಾಟಕದ ಸಾಂಸ್ಕೃತಿಕ ರಾಜಧಾನಿ, ಅರಮನೆ ಪರಂಪರೆ, ದಸರಾ ಮತ್ತು ಮೈಸೂರು ರೇಷ್ಮೆಗೆ ಪ್ರಸಿದ್ಧ.', ARRAY['heritage','cultural','religious']::TEXT[], 12.2958, 76.6394, TRUE),
        ('KA-VJN', 'vijayanagara', 'Vijayanagara', 'ವಿಜಯನಗರ', 'Kalyana Karnataka', 'District carved from Ballari in 2021 with Hosapete as headquarters; home to the Hampi UNESCO World Heritage Site.', 'ಹೊಸಪೇಟೆಯನ್ನು ಕೇಂದ್ರವಾಗಿ ಹೊಂದಿರುವ ಜಿಲ್ಲೆ; ಯುನೆಸ್ಕೋ ವಿಶ್ವ ಪರಂಪರೆಯ ಹಂಪಿಯ ನೆಲೆ.', ARRAY['heritage','cultural','religious']::TEXT[], 15.2689, 76.3909, TRUE),
        ('KA-KDG', 'kodagu', 'Kodagu', 'ಕೊಡಗು', 'Western Ghats & Malnad', 'Misty hill district in the Western Ghats known for shade-grown coffee, River Kaveri origin at Talakaveri, and Kodava culture.', 'ಪಶ್ಚಿಮ ಘಟ್ಟದ ಕಾಫಿ ತೋಟಗಳು, ತಲಕಾವೇರಿ ಮತ್ತು ಕೊಡವ ಸಂಸ್ಕೃತಿಗೆ ಪ್ರಸಿದ್ಧ.', ARRAY['nature','rural','adventure']::TEXT[], 12.3375, 75.8069, TRUE),
        ('KA-BGK', 'bagalkot', 'Bagalkot', 'ಬಾಗಲಕೋಟೆ', 'Kittur Karnataka', 'Cradle of Chalukya rock-cut architecture across Badami, Aihole, and Pattadakal.', 'ಬಾದಾಮಿ, ಐಹೊಳೆ ಮತ್ತು ಪಟ್ಟದಕಲ್ಲಿನ ಚಾಲುಕ್ಯ ವಾಸ್ತುಶಿಲ್ಪದ ನೆಲೆ.', ARRAY['heritage','cultural']::TEXT[], 16.1850, 75.6961, FALSE),
        ('KA-BLR', 'bengaluru-urban', 'Bengaluru Urban', 'ಬೆಂಗಳೂರು ನಗರ', 'Old Mysuru & Capital', 'Capital district blending botanical gardens, historic Bengaluru Fort, museums, and modern culture.', 'ರಾಜ್ಯ ರಾಜಧಾನಿ; ಉದ್ಯಾನನಗರಿ, ಐತಿಹಾಸಿಕ ಕೋಟೆ ಮತ್ತು ವಸ್ತುಸಂಗ್ರಹಾಲಯಗಳ ಕೇಂದ್ರ.', ARRAY['heritage','cultural']::TEXT[], 12.9716, 77.5946, FALSE),
        ('KA-BLRR', 'bengaluru-rural', 'Bengaluru Rural', 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', 'Old Mysuru', 'Rural and hill-fort belt surrounding Devanahalli, Nandi foothills, and weaving clusters.', 'ದೇವನಹಳ್ಳಿ ಕೋಟೆ ಮತ್ತು ಗ್ರಾಮೀಣ ಪ್ರವಾಸಿ ತಾಣಗಳ ಜಿಲ್ಲೆ.', ARRAY['rural','heritage']::TEXT[], 13.2466, 77.7112, FALSE),
        ('KA-BGM', 'belagavi', 'Belagavi', 'ಬೆಳಗಾವಿ', 'Kittur Karnataka', 'Northern Sahyadri gateway featuring Belagavi Fort, Gokak Falls, and Kittur heritage.', 'ಬೆಳಗಾವಿ ಕೋಟೆ, ಗೋಕಾಕ್ ಜಲಪಾತ ಮತ್ತು ಕಿತ್ತೂರು ಪರಂಪರೆಯ ಜಿಲ್ಲೆ.', ARRAY['heritage','nature']::TEXT[], 15.8497, 74.4977, FALSE),
        ('KA-BLY', 'ballari', 'Ballari', 'ಬಳ್ಳಾರಿ', 'Kalyana Karnataka', 'Historic fort city and gateway to mineral hills and Deccan heritage.', 'ಐತಿಹಾಸಿಕ ಬಳ್ಳಾರಿ ಕೋಟೆ ಮತ್ತು ದಖನ್ ಪರಂಪರೆಯ ಜಿಲ್ಲೆ.', ARRAY['heritage']::TEXT[], 15.1394, 76.9214, FALSE),
        ('KA-BDR', 'bidar', 'Bidar', 'ಬೀದರ್', 'Kalyana Karnataka', 'Northernmost district noted for Bahmani Bidar Fort, Guru Nanak Jhira Sahib, and Bidriware metal craft.', 'ಬೀದರ್ ಕೋಟೆ, ಗುರು ನಾನಕ್ ಝೀರಾ ಮತ್ತು ಬಿದರಿ ಕಲೆಗೆ ಹೆಸರುವಾಸಿ.', ARRAY['heritage','cultural','religious']::TEXT[], 17.9104, 77.5199, FALSE),
        ('KA-CHJ', 'chamarajanagar', 'Chamarajanagar', 'ಚಾಮರಾಜನಗರ', 'Old Mysuru', 'Forested southern border hosting Bandipur and Biligirirangana Hills wildlife sanctuaries.', 'ಬಂಡೀಪುರ ಮತ್ತು ಬಿಳಿಗಿರಿರಂಗನ ಬೆಟ್ಟಗಳ ವನ್ಯಜೀವಿ ಅಭಯಾರಣ್ಯಗಳ ಜಿಲ್ಲೆ.', ARRAY['nature','adventure','religious']::TEXT[], 11.9261, 76.9437, FALSE),
        ('KA-CHB', 'chikkaballapur', 'Chikkaballapur', 'ಚಿಕ್ಕಬಳ್ಳಾಪುರ', 'Old Mysuru', 'Home to Nandi Hills sunrise viewpoints and historic Bhoga Nandeeshwara Temple.', 'ನಂದಿ ಬೆಟ್ಟ ಮತ್ತು ಭೋಗ ನಂದೀಶ್ವರ ದೇವಾಲಯದ ನೆಲೆ.', ARRAY['nature','heritage','adventure']::TEXT[], 13.4355, 77.7315, FALSE),
        ('KA-CKM', 'chikkamagaluru', 'Chikkamagaluru', 'ಚಿಕ್ಕಮಗಳೂರು', 'Western Ghats & Malnad', 'Land of Mullayanagiri peak, Baba Budangiri, and Karnataka''s pioneering coffee plantations.', 'ಮುಳ್ಳಯ್ಯನಗಿರಿ ಶಿಖರ ಮತ್ತು ಕಾಫಿ ನಾಡು.', ARRAY['nature','adventure','rural']::TEXT[], 13.3161, 75.7720, FALSE),
        ('KA-CHT', 'chitradurga', 'Chitradurga', 'ಚಿತ್ರದುರ್ಗ', 'Central Karnataka', 'Known for the seven-tiered stone Chitradurga Fort overlooking rocky hills.', 'ಏಳು ಸುತ್ತಿನ ಕಲ್ಲಿನ ಕೋಟೆಗೆ ಪ್ರಸಿದ್ಧವಾದ ಜಿಲ್ಲೆ.', ARRAY['heritage']::TEXT[], 14.2251, 76.3980, FALSE),
        ('KA-DKD', 'dakshina-kannada', 'Dakshina Kannada', 'ದಕ್ಷಿಣ ಕನ್ನಡ', 'Karavali Coast', 'Coastal hub centered in Mangaluru featuring Panambur beaches, Dharmasthala, and Tulu-Kannada culture.', 'ಕರಾವಳಿ ನಗರ ಮಂಗಳೂರು, ಧರ್ಮಸ್ಥಳ ಮತ್ತು ತುಳು ಸಂಸ್ಕೃತಿಯ ಕೇಂದ್ರ.', ARRAY['coastal','cultural','religious']::TEXT[], 12.9141, 74.8560, FALSE),
        ('KA-DVG', 'davanagere', 'Davanagere', 'ದಾವಣಗೆರೆ', 'Central Karnataka', 'Central Karnataka commercial and educational hub famous for Benne Dose culinary heritage.', 'ಮಧ್ಯ ಕರ್ನಾಟಕದ ವಾಣಿಜ್ಯ ಕೇಂದ್ರ ಮತ್ತು ಬೆಣ್ಣೆ ದೋಸೆಗೆ ಪ್ರಸಿದ್ಧ.', ARRAY['cultural']::TEXT[], 14.4644, 75.9218, FALSE),
        ('KA-DWD', 'dharwad', 'Dharwad', 'ಧಾರವಾಡ', 'Kittur Karnataka', 'Literary and Hindustani classical music capital paired with Hubballi''s historic shrines.', 'ಸಾಹಿತ್ಯ, ಹಿಂದೂಸ್ತಾನಿ ಸಂಗೀತ ಮತ್ತು ಧಾರವಾಡ ಪೇಢೆಗೆ ಪ್ರಸಿದ್ಧ.', ARRAY['cultural','heritage']::TEXT[], 15.4589, 75.0078, FALSE),
        ('KA-GDG', 'gadag', 'Gadag', 'ಗದಗ', 'Kittur Karnataka', 'Rich in Kalyani Chalukya temple craftsmanship at Lakkundi, Dambal, and Trikuteshwara.', 'ಲಕ್ಕುಂಡಿ ಮತ್ತು ತ್ರಿಕೂಟೇಶ್ವರ ದೇವಾಲಯ ವಾಸ್ತುಶಿಲ್ಪಕ್ಕೆ ಪ್ರಸಿದ್ಧ.', ARRAY['heritage','religious']::TEXT[], 15.4315, 75.6355, FALSE),
        ('KA-HSN', 'hassan', 'Hassan', 'ಹಾಸನ', 'Old Mysuru & Malnad', 'Heartland of Hoysala stone architecture at Belur, Halebidu, and Shravanabelagola.', 'ಬೇಲೂರು, ಹಳೇಬೀಡು ಮತ್ತು ಶ್ರವಣಬೆಳಗೊಳದ ಹೊಯ್ಸಳ ಪರಂಪರೆಯ ಜಿಲ್ಲೆ.', ARRAY['heritage','religious','nature']::TEXT[], 13.0033, 76.1004, FALSE),
        ('KA-HVR', 'haveri', 'Haveri', 'ಹಾವೇರಿ', 'Kittur Karnataka', 'Byadagi spice heritage, Galaganatha riverside shrines, and Kannada literary traditions.', 'ಬ್ಯಾಡಗಿ ಮೆಣಸಿನಕಾಯಿ ಮತ್ತು ಜಾನಪದ ಪರಂಪರೆಯ ಜಿಲ್ಲೆ.', ARRAY['cultural','rural']::TEXT[], 14.7951, 75.3991, FALSE),
        ('KA-KLB', 'kalaburagi', 'Kalaburagi', 'ಕಲಬುರಗಿ', 'Kalyana Karnataka', 'Historic Deccan city featuring Gulbarga Fort, Khwaja Bande Nawaz Dargah, and Sannati.', 'ಕಲಬುರಗಿ ಕೋಟೆ ಮತ್ತು ದಖನ್ ಇತಿಹಾಸದ ಪ್ರಮುಖ ಜಿಲ್ಲೆ.', ARRAY['heritage','religious']::TEXT[], 17.3297, 76.8343, FALSE),
        ('KA-KLR', 'kolar', 'Kolar', 'ಕೋಲಾರ', 'Old Mysuru', 'Ancient Someshwara and Kotilingeshwara temples paired with Anthargange rocky trails.', 'ಸೋಮೇಶ್ವರ, ಕೋಟಿಲಿಂಗೇಶ್ವರ ಮತ್ತು ಅಂತರಗಂಗೆಯ ಜಿಲ್ಲೆ.', ARRAY['religious','adventure']::TEXT[], 13.1362, 78.1291, FALSE),
        ('KA-KPL', 'koppal', 'Koppal', 'ಕೊಪ್ಪಳ', 'Kalyana Karnataka', 'Anegundi village heritage across the Tungabhadra river, Kinhal woodcraft, and Koppal Fort.', 'ಆನೆಗೊಂದಿ ಪರಂಪರೆ ಮತ್ತು ಕಿನ್ನಾಳ ಕರಕುಶಲ ಕಲೆಯ ಜಿಲ್ಲೆ.', ARRAY['heritage','rural','cultural']::TEXT[], 15.3505, 76.1548, FALSE),
        ('KA-MDY', 'mandya', 'Mandya', 'ಮಂಡ್ಯ', 'Old Mysuru', 'Kaveri basin hosting Krishnarajasagara Dam, Ranganathittu Bird Sanctuary, and Melukote.', 'ಕೆಆರ್‌ಎಸ್, ರಂಗನತಿಟ್ಟು ಪಕ್ಷಿಧಾಮ ಮತ್ತು ಮೇಲುಕೋಟೆಯ ಜಿಲ್ಲೆ.', ARRAY['nature','religious','rural']::TEXT[], 12.5218, 76.8951, FALSE),
        ('KA-RCH', 'raichur', 'Raichur', 'ರಾಯಚೂರು', 'Kalyana Karnataka', 'Historic doab region between Krishna and Tungabhadra rivers with Raichur Fort and Maski edicts.', 'ಕೃಷ್ಣಾ-ತುಂಗಭದ್ರಾ ನಡುವಿನ ಐತಿಹಾಸಿಕ ಕೋಟೆ ಮತ್ತು ಮಸ್ಕಿ ಶಾಸನದ ನೆಲೆ.', ARRAY['heritage']::TEXT[], 16.2120, 77.3439, FALSE),
        ('KA-RMN', 'ramanagara', 'Ramanagara', 'ರಾಮನಗರ', 'Old Mysuru', 'Granite hills of Ramadevara Betta and Channapatna''s traditional wooden lacquerware toy town.', 'ಚನ್ನಪಟ್ಟಣದ ಗೊಂಬೆಗಳು ಮತ್ತು ರಾಮದೇವರ ಬೆಟ್ಟದ ಜಿಲ್ಲೆ.', ARRAY['adventure','cultural','rural']::TEXT[], 12.7209, 77.2799, FALSE),
        ('KA-SHV', 'shivamogga', 'Shivamogga', 'ಶಿವಮೊಗ್ಗ', 'Western Ghats & Malnad', 'Malnad gateway to Jog Falls, Agumbe rainforest, Kodachadri, and Keladi Ikkeri heritage.', 'ಜೋಗ ಜಲಪಾತ, ಆಗುಂಬೆ ಮತ್ತು ಕೆಳದಿ ಪರಂಪರೆಯ ಮಲೆನಾಡು ಜಿಲ್ಲೆ.', ARRAY['nature','adventure','heritage']::TEXT[], 13.9299, 75.5681, FALSE),
        ('KA-TMK', 'tumakuru', 'Tumakuru', 'ತುಮಕೂರು', 'Old Mysuru', 'Known for Siddaganga, Devarayanadurga hills, Madhugiri monolith, and Pavagada.', 'ದೇವರಾಯನದುರ್ಗ, ಮಧುಗಿರಿ ಏಕಶಿಲಾ ಬೆಟ್ಟ ಮತ್ತು ಸಿದ್ಧಗಂಗೆಯ ಜಿಲ್ಲೆ.', ARRAY['nature','religious','adventure']::TEXT[], 13.3379, 77.1173, FALSE),
        ('KA-UDP', 'udupi', 'Udupi', 'ಉಡುಪಿ', 'Karavali Coast', 'Coastal temple town famous for Sri Krishna Matha, Malpe & Kaup beaches, Yakshagana, and Udupi cuisine.', 'ಶ್ರೀ ಕೃಷ್ಣ ಮಠ, ಮಲ್ಪೆ ಬೀಚ್, ಯಕ್ಷಗಾನ ಮತ್ತು ಉಡುಪಿ ಅಡುಗೆಗೆ ಪ್ರಸಿದ್ಧ.', ARRAY['coastal','religious','cultural']::TEXT[], 13.3409, 74.7421, FALSE),
        ('KA-UTK', 'uttara-kannada', 'Uttara Kannada', 'ಉತ್ತರ ಕನ್ನಡ', 'Karavali & Sahyadri', 'Blend of Gokarna beaches, Karwar coastline, Dandeli Kali river rafting, and Banavasi heritage.', 'ಗೋಕರ್ಣ, ಕಾರವಾರ, ದಾಂಡೇಲಿ ಮತ್ತು ಬನವಾಸಿಯ ಕರಾವಳಿ-ಮಲೆನಾಡು ಜಿಲ್ಲೆ.', ARRAY['coastal','nature','adventure','religious']::TEXT[], 14.7937, 74.6869, FALSE),
        ('KA-VJP', 'vijayapura', 'Vijayapura', 'ವಿಜಯಪುರ', 'Kittur Karnataka', 'Renowned for Adil Shahi monuments including Gol Gumbaz, Ibrahim Rauza, and Bara Kaman.', 'ಗೋಲ್ ಗುಂಬಜ್ ಮತ್ತು ಆದಿಲ್ ಶಾಹಿ ಸ್ಮಾರಕಗಳ ಐತಿಹಾಸಿಕ ನಗರ.', ARRAY['heritage','cultural']::TEXT[], 16.8302, 75.7100, FALSE),
        ('KA-YDG', 'yadgir', 'Yadgir', 'ಯಾದಗಿರಿ', 'Kalyana Karnataka', 'Younger northern district along Bhima and Krishna basins with Yadgir Hill Fort.', 'ಭೀಮಾ-ಕೃಷ್ಣಾ ತೀರದ ಯಾದಗಿರಿ ಬೆಟ್ಟದ ಕೋಟೆಯ ಜಿಲ್ಲೆ.', ARRAY['heritage']::TEXT[], 16.7702, 77.1376, FALSE)
) AS d(code, slug, name, name_kn, region, overview, overview_kn, tourism_types, lat, lng, is_featured)
ON CONFLICT (code) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    name_kn = EXCLUDED.name_kn,
    region = EXCLUDED.region,
    overview = COALESCE(NULLIF(public.districts.overview, ''), EXCLUDED.overview),
    overview_kn = COALESCE(NULLIF(public.districts.overview_kn, ''), EXCLUDED.overview_kn),
    tourism_types = CASE
        WHEN cardinality(public.districts.tourism_types) = 0 THEN EXCLUDED.tourism_types
        ELSE public.districts.tourism_types
    END,
    latitude = COALESCE(public.districts.latitude, EXCLUDED.latitude),
    longitude = COALESCE(public.districts.longitude, EXCLUDED.longitude),
    is_featured = EXCLUDED.is_featured,
    source_reference = COALESCE(public.districts.source_reference, EXCLUDED.source_reference);

-- Enrich the 3 pilot districts with detailed verified background & Cloudinary cover visuals
UPDATE public.districts
SET
    historical_background = 'Historic seat of the Wadiyar dynasty, Mysuru evolved as a planned royal capital celebrated for architecture, classical arts, and educational institutions.',
    geographical_info = 'Located in southern Karnataka at the base of Chamundi Hills between the Kaveri and Kabini river basins.',
    culture_summary = 'Renowned globally for Mysuru Dasara (Nada Habba), Carnatic music, traditional silk weaving, and ivory/rosewood inlay art.',
    traditional_food = 'Mysore Pak, Mysuru Masala Dose, Nanjangud Rasabale banana, and traditional festive banana-leaf meals.',
    local_handicrafts = 'GI-tagged Mysore Silk sarees, Mysuru sandalwood carvings, traditional Mysuru paintings, and rosewood inlay.',
    cover_image_url = 'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008150/oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight.jpg',
    cover_image_public_id = 'oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight',
    image_attribution = 'Original OoruNodi editorial visual stored on Cloudinary'
WHERE slug = 'mysuru';

UPDATE public.districts
SET
    historical_background = 'Named after the Vijayanagara Empire (14th–16th century CE), whose capital stood at Hampi along the Tungabhadra river.',
    geographical_info = 'Situated in central-eastern Karnataka characterized by dramatic granite boulder hills and the Tungabhadra river valley.',
    culture_summary = 'Celebrated for Vijayanagara stone temple architecture, classical music traditions, and the annual Hampi Utsav cultural celebrations.',
    traditional_food = 'North Karnataka Jolada Rotti, Yennegai brinjal curry, Mirchi Bajji, and Dharwad/regional sweet traditions.',
    local_handicrafts = 'Banjara embroidery, stone carving crafts, and neighbouring Anegundi banana-fiber handicrafts.',
    cover_image_url = 'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008154/oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise.jpg',
    cover_image_public_id = 'oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise',
    image_attribution = 'Original OoruNodi editorial visual stored on Cloudinary'
WHERE slug = 'vijayanagara';

UPDATE public.districts
SET
    historical_background = 'Ruled historically by the Haleri kings and famed for distinct Kodava highland traditions and early Indian coffee cultivation.',
    geographical_info = 'Nestled on the eastern slopes of the Western Ghats, containing Talakaveri—the source of the River Kaveri—and evergreen forest reserves.',
    culture_summary = 'Rich in Kodava folk songs, Puthari harvest festival traditions, traditional attire, and community hospitality.',
    traditional_food = 'Kadambuttu rice dumplings, Pandi Curry, Bamboo shoot (Baimbale) dishes, Noolputtu, and Kodagu Arabica coffee.',
    local_handicrafts = 'Kodagu honey, cardamom & pepper spice harvests, and traditional woodcraft.',
    cover_image_url = 'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008146/oorunodi/public/homepage/karnataka-western-ghats-hero.jpg',
    cover_image_public_id = 'oorunodi/public/homepage/karnataka-western-ghats-hero',
    image_attribution = 'Original OoruNodi editorial visual stored on Cloudinary'
WHERE slug = 'kodagu';

-- 3. Seed Pilot Taluks
INSERT INTO public.taluks (district_id, name, name_kn, is_active)
SELECT d.id, t.name, t.name_kn, TRUE
FROM public.districts d
JOIN (
    VALUES
        ('mysuru', 'Mysuru', 'ಮೈಸೂರು'),
        ('mysuru', 'Nanjangud', 'ನಂಜನಗೂಡು'),
        ('vijayanagara', 'Hosapete', 'ಹೊಸಪೇಟೆ'),
        ('kodagu', 'Madikeri', 'ಮಡಿಕೇರಿ'),
        ('kodagu', 'Virajpet', 'ವಿರಾಜಪೇಟೆ'),
        ('kodagu', 'Somwarpet', 'ಸೋಮವಾರಪೇಟೆ')
) AS t(dist_slug, name, name_kn) ON d.slug = t.dist_slug
ON CONFLICT (district_id, name) DO NOTHING;

-- 4. Seed Pilot Verified Destinations (Mysuru, Hampi in Vijayanagara, Kodagu)
WITH d_map AS (
    SELECT id, state_id, slug FROM public.districts WHERE slug IN ('mysuru', 'vijayanagara', 'kodagu')
),
t_map AS (
    SELECT t.id, t.name, d.slug AS dist_slug
    FROM public.taluks t
    JOIN public.districts d ON d.id = t.district_id
)
INSERT INTO public.destinations (
    state_id, district_id, taluk_id, slug, name, name_kn, locality,
    description, description_kn, historical_info, cultural_info,
    latitude, longitude, best_time_to_visit,
    tourism_types, main_attractions, visiting_hours, entry_fees,
    accessibility_info, visitor_guidelines, source_references,
    publication_status, is_featured
)
SELECT
    dm.state_id,
    dm.id,
    (SELECT tm.id FROM t_map tm WHERE tm.dist_slug = dm.slug AND tm.name = dest.taluk_name LIMIT 1),
    dest.slug,
    dest.name,
    dest.name_kn,
    dest.locality,
    dest.description,
    dest.description_kn,
    dest.historical_info,
    dest.cultural_info,
    dest.lat,
    dest.lng,
    dest.best_time,
    dest.tourism_types,
    dest.attractions,
    dest.visiting_hours,
    dest.entry_fees,
    dest.accessibility_info,
    dest.guidelines,
    ARRAY['Karnataka Tourism Official Portal', 'Archaeological Survey of India / District Administration']::TEXT[],
    'published',
    dest.is_featured
FROM d_map dm
JOIN (
    VALUES
        (
            'mysuru', 'Mysuru', 'mysuru-palace', 'Mysuru Palace (Amba Vilas)', 'ಮೈಸೂರು ಅರಮನೆ', 'Sayyaji Rao Road, Mysuru',
            'Iconic Indo-Saracenic royal palace in the heart of Mysuru, celebrated for stained-glass pavilions, carved wooden doors, and evening illumination.',
            'ಮೈಸೂರು ನಗರದ ಹೃದಯಭಾಗದಲ್ಲಿರುವ ಭವ್ಯ ಅಂಬಾ ವಿಲಾಸ ಅರಮನೆ.',
            'Designed by British architect Henry Irwin and completed in 1912 for the Wadiyar royal family after the earlier wooden palace burned down.',
            'Central venue of the annual Mysuru Dasara celebrations and classical music concerts.',
            12.3052, 76.6552, 'October to March (especially during Dasara and winter evenings)',
            ARRAY['heritage','cultural']::TEXT[],
            ARRAY['Durbar Hall','Kalyana Mantapa','Royal Armoury','Evening Palace Illumination']::TEXT[],
            NULL, NULL,
            'Wheelchair ramps and paved courtyard access available at designated entry gates; confirm current facilities directly at palace ticket counters.',
            ARRAY['Follow photography rules inside the main palace halls','Respect footwear storage zones','Verify official illumination timings locally']::TEXT[],
            TRUE
        ),
        (
            'mysuru', 'Mysuru', 'chamundi-hill', 'Chamundi Hill', 'ಚಾಮುಂಡಿ ಬೆಟ್ಟ', 'Chamundi Hill Road, Mysuru',
            'Sacred hilltop overlooking Mysuru city, home to the ancient Sri Chamundeshwari Temple and the monolithic granite Nandi statue.',
            'ಮೈಸೂರು ನಗರವನ್ನು ಕಾಣುವ ಪವಿತ್ರ ಚಾಮುಂಡಿ ಬೆಟ್ಟ ಮತ್ತು ನಂದಿ ಪ್ರತಿಮೆ.',
            'Features shrines dating back to Hoysala and Vijayanagara periods with major additions under the Mysuru Wadiyars.',
            'Deeply intertwined with Mysuru''s Nada Devate tradition and stone-step pilgrimage.',
            12.2724, 76.6708, 'Early mornings and October to February',
            ARRAY['religious','nature','heritage']::TEXT[],
            ARRAY['Sri Chamundeshwari Temple','Monolithic Nandi Statue','1,000 Stone Steps Trail','Mysuru City Viewpoint']::TEXT[],
            NULL, NULL, NULL,
            ARRAY['Carry water if climbing the stone steps','Avoid plastic litter along the hill reserve']::TEXT[],
            FALSE
        ),
        (
            'vijayanagara', 'Hosapete', 'hampi', 'Hampi', 'ಹಂಪಿ', 'Hampi, Hosapete Taluk, Vijayanagara',
            'UNESCO World Heritage monument complex on the banks of the Tungabhadra river, preserving the monumental stone capital of the Vijayanagara Empire.',
            'ತುಂಗಭದ್ರಾ ನದಿಯ ತೀರದಲ್ಲಿರುವ ಯುನೆಸ್ಕೋ ವಿಶ್ವ ಪರಂಪರೆಯ ವಿಜಯನಗರ ಸಾಮ್ರಾಜ್ಯದ ರಾಜಧಾನಿ ಹಂಪಿ.',
            'Capital of the Vijayanagara Empire (14th to 16th century CE), famed for Dravidian temple complexes, royal enclosures, and hydraulic engineering.',
            'Living heritage site anchored by the Virupaksha Temple, Purandara Dasa Mantapa, and the annual Hampi Utsav.',
            15.3350, 76.4600, 'October to February for cooler daytime exploration',
            ARRAY['heritage','cultural','religious']::TEXT[],
            ARRAY['Vittala Temple & Stone Chariot','Virupaksha Temple','Lotus Mahal & Elephant Stables','Matanga Hill Sunrise Point']::TEXT[],
            NULL, NULL,
            'Terrain includes uneven stone pathways and hillock steps; battery buggies operate on specific stretches near Vittala Temple.',
            ARRAY['Do not climb or deface protected ASI stone monuments','Carry sun protection and drinking water','Use authorized local guides where possible']::TEXT[],
            TRUE
        ),
        (
            'kodagu', 'Madikeri', 'abbey-falls', 'Abbey Falls', 'ಅಬ್ಬೆ ಜಲಪಾತ', 'Hebbettageri, Near Madikeri, Kodagu',
            'Scenic waterfall tucked inside private coffee and spice estates near Madikeri, framed by lush Western Ghats greenery.',
            'ಮಡಿಕೇರಿ ಸಮೀಪದ ಕಾಫಿ ಮತ್ತು ಮಸಾಲೆ ತೋಟಗಳ ನಡುವಿನ ರಮಣೀಯ ಅಬ್ಬೆ ಜಲಪಾತ.',
            'Formerly called Jessy Falls; flows through coffee estates into the Kaveri river basin.',
            'Popular nature highlight showcasing Kodagu''s monsoon and post-monsoon forest ecology.',
            12.4583, 75.7165, 'July to January (post-monsoon flow is clearest)',
            ARRAY['nature','rural']::TEXT[],
            ARRAY['Hanging Bridge Viewpoint','Coffee & Pepper Estate Walk']::TEXT[],
            NULL, NULL, NULL,
            ARRAY['Do not enter the water near slippery rocks','Keep footpaths free of plastic waste']::TEXT[],
            TRUE
        ),
        (
            'kodagu', 'Madikeri', 'talakaveri', 'Talakaveri', 'ತಲಕಾವೇರಿ', 'Brahmagiri Hills, Bhagamandala, Kodagu',
            'Revered source of the River Kaveri high in the Brahmagiri hills of Kodagu, surrounded by misty shola grasslands.',
            'ಬ್ರಹ್ಮಗಿರಿ ಬೆಟ್ಟಗಳಲ್ಲಿ ಕಾವೇರಿ ನದಿಯ ಉಗಮ ಸ್ಥಾನ ತಲಕಾವೇರಿ.',
            'Traditional pilgrimage shrine marking the sacred spring (Kundike) where the Kaveri originates.',
            'Central to Kodava heritage and Tula Sankramana observances.',
            12.3853, 75.4908, 'October to March (misty views year-round except heavy monsoon fog)',
            ARRAY['religious','nature']::TEXT[],
            ARRAY['Sacred Kaveri Kundike','Brahmagiri Viewpoint Steps','Bhagamandala Triveni Sangama']::TEXT[],
            NULL, NULL, NULL,
            ARRAY['Follow temple dress and quiet-zone etiquette','Check local fog visibility in monsoon']::TEXT[],
            FALSE
        ),
        (
            'kodagu', 'Madikeri', 'rajas-seat-madikeri', 'Raja''s Seat', 'ರಾಜಾಸ್ ಸೀಟ್', 'Stuart Hill, Madikeri, Kodagu',
            'Hilltop garden pavilion in Madikeri offering panoramic sunrise and sunset views across the misty Kodagu valleys.',
            'ಮಡಿಕೇರಿಯ ಕಣಿವೆಗಳ ಸೂರ್ಯಾಸ್ತ ದೃಶ್ಯಕ್ಕೆ ಪ್ರಸಿದ್ಧವಾದ ರಾಜಾಸ್ ಸೀಟ್.',
            'Historic vantage point frequented by the Haleri rulers of Kodagu.',
            'Maintained public garden celebrating Madikeri''s cool highland climate.',
            12.4143, 75.7369, 'October to May (sunrise & sunset)',
            ARRAY['nature','heritage']::TEXT[],
            ARRAY['Valley View Pavilion','Madikeri Sunset Point']::TEXT[],
            NULL, NULL, NULL,
            ARRAY['Arrive before sunset for clear valley views']::TEXT[],
            FALSE
        )
) AS dest(
    dist_slug, taluk_name, slug, name, name_kn, locality,
    description, description_kn, historical_info, cultural_info,
    lat, lng, best_time, tourism_types, attractions,
    visiting_hours, entry_fees, accessibility_info, guidelines, is_featured
) ON dm.slug = dest.dist_slug
ON CONFLICT (slug) DO UPDATE SET
    description = EXCLUDED.description,
    description_kn = EXCLUDED.description_kn,
    historical_info = EXCLUDED.historical_info,
    cultural_info = EXCLUDED.cultural_info,
    tourism_types = EXCLUDED.tourism_types,
    main_attractions = EXCLUDED.main_attractions,
    accessibility_info = EXCLUDED.accessibility_info,
    visitor_guidelines = EXCLUDED.visitor_guidelines,
    source_references = EXCLUDED.source_references,
    publication_status = 'published',
    is_featured = EXCLUDED.is_featured;

-- 5. Seed Verified Cloudinary Destination Images (idempotent)
INSERT INTO public.destination_images (
    destination_id, cloudinary_asset_id, cloudinary_public_id,
    secure_url, alt_text, alt_text_kn, attribution, is_primary, sort_order
)
SELECT d.id, img.asset_id, img.public_id, img.secure_url, img.alt_en, img.alt_kn,
       'Original OoruNodi editorial visual stored on Cloudinary', TRUE, 0
FROM public.destinations d
JOIN (
    VALUES
        (
            'mysuru-palace',
            'e5e1f61b8eac9fac7ece21fca9812359',
            'oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008150/oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight.jpg',
            'Illuminated Indo-Saracenic Mysuru Palace at twilight',
            'ಸಂಜೆಯ ದೀಪಾಲಂಕಾರದಲ್ಲಿ ಮೈಸೂರು ಅರಮನೆ'
        ),
        (
            'hampi',
            '8877e290e580757222ea309b2934a425',
            'oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008154/oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise.jpg',
            'Carved granite Stone Chariot monument of Hampi in Vijayanagara district at sunrise',
            'ವಿಜಯನಗರ ಜಿಲ್ಲೆಯ ಹಂಪಿಯ ಕಲ್ಲಿನ ರಥ ಸ್ಮಾರಕ'
        ),
        (
            'abbey-falls',
            '88020994dfea6d633c6c99af21509b04',
            'oorunodi/public/homepage/karnataka-western-ghats-hero',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008146/oorunodi/public/homepage/karnataka-western-ghats-hero.jpg',
            'Misty Western Ghats hills and lush valleys representing Kodagu nature',
            'ಕೊಡಗಿನ ಪಶ್ಚಿಮ ಘಟ್ಟದ ಹಸಿರು ಬೆಟ್ಟಗಳು'
        )
) AS img(dest_slug, asset_id, public_id, secure_url, alt_en, alt_kn) ON d.slug = img.dest_slug
WHERE NOT EXISTS (
    SELECT 1 FROM public.destination_images existing
    WHERE existing.destination_id = d.id AND existing.cloudinary_public_id = img.public_id
);

-- 6. Seed Culture & Heritage Highlights across North, South, Coastal & Malnad Karnataka
INSERT INTO public.cultural_highlights (
    slug, title, title_kn, category, region, district_id,
    summary, summary_kn, content, content_kn,
    image_url, image_attribution, source_reference, publication_status, is_featured
)
SELECT
    c.slug, c.title, c.title_kn, c.category, c.region,
    (SELECT id FROM public.districts WHERE slug = c.dist_slug LIMIT 1),
    c.summary, c.summary_kn, c.content, c.content_kn,
    c.image_url, c.attribution, c.source_ref, 'published', c.is_featured
FROM (
    VALUES
        (
            'mysuru-dasara', 'Mysuru Dasara (Nada Habba)', 'ಮೈಸೂರು ದಸರಾ (ನಾಡಹಬ್ಬ)', 'festivals', 'Old Mysuru', 'mysuru',
            'Karnataka''s 10-day state festival culminating in the Vijayadashami Jumboo Savari procession in Mysuru.',
            'ವಿಜಯದಶಮಿ ಜಂಬೂ ಸವಾರಿಯೊಂದಿಗೆ ಮುಕ್ತಾಯಗೊಳ್ಳುವ ಹತ್ತು ದಿನಗಳ ಕರ್ನಾಟಕ ನಾಡಹಬ್ಬ.',
            'Celebrated for over four centuries since the Vijayanagara and Wadiyar eras, Mysuru Dasara brings together illuminated heritage streets, classical music and dance performances at Mysuru Palace, traditional Gombe (doll) displays in homes, and the Vijayadashami procession.',
            'ನಾಲ್ಕು ಶತಮಾನಗಳಿಗೂ ಹೆಚ್ಚು ಇತಿಹಾಸವಿರುವ ಮೈಸೂರು ದಸರಾ ನಾಡಹಬ್ಬವು ಸಂಗೀತ, ನೃತ್ಯ, ದೀಪಾಲಂಕಾರ ಮತ್ತು ಜಂಬೂ ಸವಾರಿಗೆ ಹೆಸರುವಾಸಿ.',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008150/oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight.jpg',
            'Original OoruNodi visual stored on Cloudinary', 'Karnataka State Tourism & Mysuru District Heritage Records', TRUE
        ),
        (
            'yakshagana', 'Yakshagana', 'ಯಕ್ಷಗಾನ', 'folk_dances', 'Coastal Karnataka (Karavali)', 'udupi',
            'Traditional coastal dance-drama combining vibrant headgear, rhythmic chande-maddale percussion, and mythological storytelling.',
            'ಕರ್ನಾಟಕದ ಕರಾವಳಿ ಭಾಗದ ವರ್ಣರಂಜಿತ ವೇಷಭೂಷಣ, ಚೆಂಡೆ-ಮದ್ದಳೆ ಹಾಗೂ ಪುರಾಣ ಕಥನದ ಜಾನಪದ ಕಲೆ.',
            'Performed predominantly across Dakshina Kannada, Udupi, Uttara Kannada, and parts of Malnad, Yakshagana blends improvised Kannada/Tulu dialogue, intricate footwork, and classical Bhagavathike singing—often through overnight performances.',
            'ಉಡುಪಿ, ದಕ್ಷಿಣ ಕನ್ನಡ ಮತ್ತು ಉತ್ತರ ಕನ್ನಡ ಜಿಲ್ಲೆಗಳಲ್ಲಿ ರಾತ್ರಿಯಿಡೀ ನಡೆಯುವ ಪ್ರಸಿದ್ಧ ಕರಾವಳಿ ರಂಗಕಲೆ.',
            NULL, NULL, 'Karnataka Janapada Academy & Coastal Cultural Documentation', TRUE
        ),
        (
            'dollu-kunitha', 'Dollu Kunitha', 'ಡೊಳ್ಳು ಕುಣಿತ', 'folk_dances', 'Central & South Karnataka', 'davanagere',
            'Energetic traditional drum dance led by Kuruba community artists playing resonant cylindrical dollu drums.',
            'ಕುರುಬ ಸಮುದಾಯದ ಕಲಾವಿದರಿಂದ ಡೊಳ್ಳು ವಾದ್ಯದೊಂದಿಗೆ ಪ್ರದರ್ಶಿಸಲಾಗುವ ಶಕ್ತಿಯುತ ಜಾನಪದ ನೃತ್ಯ.',
            'Recognized among Karnataka''s hallmark folk art forms, Dollu Kunitha unites rhythmic percussion, synchronized circular formations, and traditional folk songs performed during festivals and cultural processions.',
            'ಉತ್ಸವಗಳು ಮತ್ತು ಸಾಂಸ್ಕೃತಿಕ ಮೆರವಣಿಗೆಗಳಲ್ಲಿ ಡೊಳ್ಳಿನ ತಾಳಕ್ಕೆ ತಕ್ಕಂತೆ ನಡೆಯುವ ಸಮೂಹ ನೃತ್ಯ.',
            NULL, NULL, 'Karnataka Janapada Academy', TRUE
        ),
        (
            'kambala', 'Kambala', 'ಕಂಬಳ', 'regional_traditions', 'Coastal Karnataka (Tulu Nadu)', 'dakshina-kannada',
            'Traditional agrarian buffalo-racing custom rooted in the post-harvest paddy fields of coastal Dakshina Kannada and Udupi.',
            'ಕರಾವಳಿ ಭಾಗದ ಭತ್ತದ ಗದ್ದೆಗಳಲ್ಲಿ ನಡೆಯುವ ಸಾಂಪ್ರದಾಯಿಕ ಕೃಷಿ ಸಂಸ್ಕೃತಿಯ ಕಂಬಳ.',
            'Held traditionally between November and March in coastal Karnataka, Kambala reflects rural gratitude for harvest and strong community participation across Tulu Nadu.',
            'ನವೆಂಬರ್‌ನಿಂದ ಮಾರ್ಚ್ ನಡುವೆ ದಕ್ಷಿಣ ಕನ್ನಡ ಮತ್ತು ಉಡುಪಿಯಲ್ಲಿ ನಡೆಯುವ ಗ್ರಾಮೀಣ ಉತ್ಸವ.',
            NULL, NULL, 'Coastal Karnataka Agrarian & Cultural Records', FALSE
        ),
        (
            'hampi-vijayanagara-heritage', 'Hampi Stone Architecture & Heritage', 'ಹಂಪಿ ಶಿಲ್ಪಕಲೆ ಮತ್ತು ಪರಂಪರೆ', 'historical_monuments', 'Kalyana Karnataka', 'vijayanagara',
            'Monumental 14th–16th century Dravidian temples, musical pillars, stepwells, and royal bazaars of Vijayanagara.',
            '೧೪–೧೬ನೇ ಶತಮಾನದ ವಿಜಯನಗರ ಸಾಮ್ರಾಜ್ಯದ ಶಿಲ್ಪಕಲೆ, ಕಲ್ಲಿನ ರಥ ಮತ್ತು ಸಂಗೀತ ಕಂಬಗಳು.',
            'Centered in Vijayanagara district around Hampi and Anegundi, the heritage complex showcases Virupaksha Temple, the Vittala Stone Chariot, Pushkarani stepped tanks, and Indo-Islamic influenced royal enclosures.',
            'ವಿಜಯನಗರ ಜಿಲ್ಲೆಯ ಹಂಪಿಯಲ್ಲಿರುವ ವಿರೂಪಾಕ್ಷ ದೇವಾಲಯ, ವಿಠಲ ದೇವಾಲಯದ ಕಲ್ಲಿನ ರಥ ಮತ್ತು ಪುಷ್ಕರಣಿಗಳು ವಿಶ್ವವಿಖ್ಯಾತ.',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008154/oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise.jpg',
            'Original OoruNodi visual stored on Cloudinary', 'UNESCO World Heritage Centre & ASI', TRUE
        ),
        (
            'north-karnataka-traditions', 'North Karnataka Traditions & Vachana Heritage', 'ಉತ್ತರ ಕರ್ನಾಟಕದ ಸಂಪ್ರದಾಯ ಮತ್ತು ವಚನ ಪರಂಪರೆ', 'regional_traditions', 'North Karnataka', 'vijayapura',
            'Rich tapestry of 12th-century Vachana literature, folk theatre (Bayalata), Jolada Rotti cuisine, and Deccan heritage.',
            'ವಚನ ಸಾಹಿತ್ಯ, ಬಯಲಾಟ, ಜೋಳದ ರೊಟ್ಟಿ ಆಹಾರ ಮತ್ತು ದಖನ್ ವಾಸ್ತುಶಿಲ್ಪದ ಶ್ರೀಮಂತ ಪರಂಪರೆ.',
            'Across Bagalkot, Vijayapura, Dharwad, Kalaburagi, and Bidar, North Karnataka preserves Kalyani Chalukya shrines, Basava Vachana philosophy, Hindustani classical gharana lineages, and distinct regional crafts.',
            'ಬಾದಾಮಿ, ವಿಜಯಪುರ, ಧಾರವಾಡ ಮತ್ತು ಬೀದರ್‌ಗಳಲ್ಲಿ ವಚನ ಪರಂಪರೆ ಹಾಗೂ ಹಿಂದೂಸ್ತಾನಿ ಸಂಗೀತ ಜೀವಂತವಾಗಿದೆ.',
            NULL, NULL, 'Karnataka Cultural & Literary Archives', FALSE
        ),
        (
            'channapatna-toys', 'Channapatna Handicrafts', 'ಚನ್ನಪಟ್ಟಣದ ಕರಕುಶಲ ಗೊಂಬೆಗಳು', 'handicrafts', 'Old Mysuru', 'ramanagara',
            'GI-tagged wooden lacquerware toys handcrafted from soft Aale Mara (wrightia tinctoria) wood using natural vegetable dyes.',
            'ಆಲೆ ಮರ ಮತ್ತು ನೈಸರ್ಗಿಕ ಬಣ್ಣಗಳಿಂದ ತಯಾರಿಸುವ ಜಿಐ ಟ್ಯಾಗ್ ಪಡೆದ ಚನ್ನಪಟ್ಟಣದ ಮರದ ಗೊಂಬೆಗಳು.',
            'Practiced for over two centuries in Channapatna (Ramanagara district), artisans turn seasoned ivory-wood on lathes and coat them with non-toxic natural lac and plant pigments.',
            'ರಾಮನಗರ ಜಿಲ್ಲೆಯ ಚನ್ನಪಟ್ಟಣದಲ್ಲಿ ಕಲಾವಿದರು ನೈಸರ್ಗಿಕ ಬಣ್ಣಗಳಿಂದ ಮರದ ಗೊಂಬೆಗಳನ್ನು ತಯಾರಿಸುತ್ತಾರೆ.',
            NULL, NULL, 'Geographical Indications Registry (India)', TRUE
        ),
        (
            'traditional-silk-and-weaving', 'Mysuru Silk & Ilkal Handloom Weaving', 'ಮೈಸೂರು ರೇಷ್ಮೆ ಮತ್ತು ಇಳಕಲ್ ನೇಯ್ಗೆ', 'traditional_clothing', 'Pan-Karnataka', 'mysuru',
            'Signature Karnataka handloom traditions ranging from GI-tagged Mysore Silk sarees to Bagalkot''s Ilkal kasuti weaves.',
            'ಮೈಸೂರು ರೇಷ್ಮೆ ಸೀರೆಗಳು ಮತ್ತು ಬಾಗಲಕೋಟೆಯ ಇಳಕಲ್ ಕಸೂತಿ ಕೈಮಗ್ಗದ ಪರಂಪರೆ.',
            'Karnataka''s textile heritage spans southern sericulture and silk weaving in Mysuru and Molakalmuru alongside northern cotton-silk Ilkal sarees featuring distinctive tope teni border joins.',
            'ದಕ್ಷಿಣದ ಮೈಸೂರು ರೇಷ್ಮೆ ಮತ್ತು ಉತ್ತರದ ಇಳಕಲ್ ಸೀರೆಗಳು ಕರ್ನಾಟಕದ ಹೆಮ್ಮೆಯ ನೇಯ್ಗೆ ಪರಂಪರೆ.',
            NULL, NULL, 'Karnataka Handloom & GI Documentation', FALSE
        ),
        (
            'karnataka-regional-cuisine', 'Regional Karnataka Cuisine', 'ಕರ್ನಾಟಕದ ಪ್ರಾದೇಶಿಕ ಆಹಾರ ಪರಂಪರೆ', 'local_cuisine', 'Pan-Karnataka', 'udupi',
            'Four distinct culinary regions—Old Mysuru, Udupi-Karavali, Malnad-Kodagu, and North Karnataka—celebrating local grains and spices.',
            'ಹಳೆ ಮೈಸೂರು, ಕರಾವಳಿ ಉಡುಪಿ, ಮಲೆನಾಡು-ಕೊಡಗು ಮತ್ತು ಉತ್ತರ ಕರ್ನಾಟಕದ ವೈವಿಧ್ಯಮಯ ಆಹಾರ ಸಂಸ್ಕೃತಿ.',
            'From Bisi Bele Bath, Ragi Mudde, and Mysore Pak to Udupi vegetarian temple fare, Neer Dose, Kodagu Pandi Curry, and North Karnataka Jolada Rotti with Yennegai, every district offers distinct heritage flavors.',
            'ಬಿಸಿಬೇಳೆ ಬಾತ್, ರಾಗಿ ಮುದ್ದೆ, ನೀರ್ ದೋಸೆ, ಉಡುಪಿ ಶೈಲಿ ಮತ್ತು ಜೋಳದ ರೊಟ್ಟಿ ಕರ್ನಾಟಕದ ರುಚಿ ವೈವಿಧ್ಯ.',
            NULL, NULL, 'Karnataka Culinary Heritage Documentation', TRUE
        )
) AS c(
    slug, title, title_kn, category, region, dist_slug,
    summary, summary_kn, content, content_kn,
    image_url, attribution, source_ref, is_featured
)
ON CONFLICT (slug) DO UPDATE SET
    summary = EXCLUDED.summary,
    content = EXCLUDED.content,
    image_url = COALESCE(public.cultural_highlights.image_url, EXCLUDED.image_url),
    publication_status = 'published',
    is_featured = EXCLUDED.is_featured;

-- 7. Seed Published Cultural Events (Never fabricate unconfirmed future dates)
INSERT INTO public.cultural_events (
    slug, title, title_kn, event_type, description, description_kn,
    district_id, venue, start_date, end_date, dates_confirmed, date_note,
    image_url, image_attribution, source_reference, publication_status, is_featured
)
SELECT
    e.slug, e.title, e.title_kn, e.event_type, e.description, e.description_kn,
    (SELECT id FROM public.districts WHERE slug = e.dist_slug LIMIT 1),
    e.venue, e.start_date, e.end_date, e.dates_confirmed, e.date_note,
    e.image_url, e.attribution, e.source_ref, 'published', e.is_featured
FROM (
    VALUES
        (
            'mysuru-dasara-utsav', 'Mysuru Dasara Festival', 'ಮೈಸೂರು ದಸರಾ ಮಹೋತ್ಸವ', 'heritage_festival',
            'Ten-day state cultural festival celebrating heritage, music, palace illumination, and the Vijayadashami procession in Mysuru.',
            'ಮೈಸೂರಿನಲ್ಲಿ ನಡೆಯುವ ಹತ್ತು ದಿನಗಳ ಸಾಂಸ್ಕೃತಿಕ ಮತ್ತು ಪರಂಪರೆಯ ನಾಡಹಬ್ಬ.',
            'mysuru', 'Mysuru Palace & City Procession Route',
            NULL::DATE, NULL::DATE, FALSE,
            'Annual autumn festival (Ashwin month); official Gregorian dates are announced each year by the Government of Karnataka.',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008150/oorunodi/destinations/ka-mys/mysuru-palace/images/mysuru-palace-twilight.jpg',
            'Original OoruNodi visual stored on Cloudinary', 'Government of Karnataka Dasara Portal', TRUE
        ),
        (
            'hampi-utsav', 'Hampi Utsav', 'ಹಂಪಿ ಉತ್ಸವ', 'heritage_festival',
            'Cultural and performing arts festival hosted amid the Vijayanagara monuments of Hampi with classical music, dance, and light shows.',
            'ಹಂಪಿಯ ವಿಜಯನಗರ ಸ್ಮಾರಕಗಳ ನಡುವೆ ನಡೆಯುವ ಭವ್ಯ ಸಾಂಸ್ಕೃತಿಕ ಉತ್ಸವ.',
            'vijayanagara', 'Hampi Heritage Grounds, Hosapete',
            NULL::DATE, NULL::DATE, FALSE,
            'Annual festival dates are announced officially by the Vijayanagara district administration.',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008154/oorunodi/destinations/ka-vjn/hampi/images/hampi-stone-chariot-sunrise.jpg',
            'Original OoruNodi visual stored on Cloudinary', 'Vijayanagara District Administration / Karnataka Tourism', TRUE
        ),
        (
            'kodagu-puthari-harvest', 'Kodagu Puthari Harvest Festival', 'ಕೊಡಗು ಪುತ್ತರಿ ಸುಗ್ಗಿ ಹಬ್ಬ', 'cultural_fair',
            'Traditional post-monsoon rice harvest celebration across Kodagu featuring community folk dances, music, and festive meals.',
            'ಕೊಡಗಿನ ಸಾಂಪ್ರದಾಯಿಕ ಭತ್ತದ ಕೊಯ್ಲು ಮತ್ತು ಜಾನಪದ ಸುಗ್ಗಿ ಹಬ್ಬ.',
            'kodagu', 'Community Mandus & Villages across Kodagu',
            NULL::DATE, NULL::DATE, FALSE,
            'Celebrated annually in November–December based on the traditional Kodava calendar; dates to be announced.',
            'https://res.cloudinary.com/dbq1w6izr/image/upload/v1797008146/oorunodi/public/homepage/karnataka-western-ghats-hero.jpg',
            'Original OoruNodi visual stored on Cloudinary', 'Kodava Cultural Archives', TRUE
        ),
        (
            'karaga-shaktiotsava', 'Bengaluru Karaga Festival', 'ಬೆಂಗಳೂರು ಕರಗ ಉತ್ಸವ', 'temple_utsava',
            'Centuries-old heritage night procession centered at the Dharmaraya Swamy Temple in Bengaluru.',
            'ಬೆಂಗಳೂರಿನ ಧರ್ಮರಾಯ ಸ್ವಾಮಿ ದೇವಾಲಯದ ಶತಮಾನಗಳ ಇತಿಹಾಸದ ಕರಗ ಉತ್ಸವ.',
            'bengaluru-urban', 'Sri Dharmaraya Swamy Temple, Bengaluru',
            NULL::DATE, NULL::DATE, FALSE,
            'Held annually on Chaitra Purnima; exact calendar date announced prior to the festival.',
            NULL, NULL, 'Bengaluru Heritage Records', FALSE
        )
) AS e(
    slug, title, title_kn, event_type, description, description_kn,
    dist_slug, venue, start_date, end_date, dates_confirmed, date_note,
    image_url, attribution, source_ref, is_featured
)
ON CONFLICT (slug) DO UPDATE SET
    description = EXCLUDED.description,
    date_note = EXCLUDED.date_note,
    image_url = COALESCE(public.cultural_events.image_url, EXCLUDED.image_url),
    publication_status = 'published',
    is_featured = EXCLUDED.is_featured;
