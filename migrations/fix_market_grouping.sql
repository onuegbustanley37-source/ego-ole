-- =========================================================================
-- EGO OLE MARKET GROUPING & GEOGRAPHY MIGRATION SCRIPT
-- Enforces compulsory data model:
-- market_name, market_day (Eke / Orie / Afor / Nkwo), town, LGA, state, address, latitude, longitude
-- =========================================================================

-- 1. Ensure compulsory columns exist on the `markets` table
ALTER TABLE markets ADD COLUMN IF NOT EXISTS town text;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS longitude double precision;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS market_name text;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS market_day text;
ALTER TABLE markets ADD COLUMN IF NOT EXISTS is_daily boolean DEFAULT false;

-- 2. Audit and correct ANAMBRA STATE markets
-- Awka Town (Awka South LGA) - Awka markets ONLY
UPDATE markets
SET 
    name = 'Eke Awka Market',
    market_name = 'Eke Awka Market',
    town = 'Awka',
    city = 'Awka',
    lga = 'Awka South',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = false,
    address = 'Zik Avenue, Awka',
    location = 'Zik Avenue, Awka',
    latitude = 6.2105,
    longitude = 7.0719
WHERE id = 'mkt_eke_awka' OR LOWER(name) LIKE '%eke awka%';

UPDATE markets
SET 
    name = 'Nkwo Amenyi Market',
    market_name = 'Nkwo Amenyi Market',
    town = 'Awka',
    city = 'Awka',
    lga = 'Awka South',
    state = 'Anambra',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Amaenyi, Zik Avenue, Awka',
    location = 'Amaenyi, Zik Avenue, Awka',
    latitude = 6.2215,
    longitude = 7.0780
WHERE id = 'mkt_nkwo_amenyi' OR LOWER(name) LIKE '%amenyi%' OR LOWER(name) LIKE '%amaenyi%';

-- Adazi-Nnukwu Town (Anaocha LGA) - NOT Awka
UPDATE markets
SET 
    name = 'Afor Adazi Market',
    market_name = 'Afor Adazi Market',
    town = 'Adazi-Nnukwu',
    city = NULL,
    lga = 'Anaocha',
    state = 'Anambra',
    market_day = 'Afor',
    is_daily = false,
    address = 'Afor Market Square, Adazi-Nnukwu',
    location = 'Afor Market Square, Adazi-Nnukwu',
    latitude = 6.1030,
    longitude = 7.0195
WHERE id = 'mkt_afor_adazi' OR LOWER(name) LIKE '%adazi%';

-- Nibo Town (Awka South LGA) - NOT Awka town
UPDATE markets
SET 
    name = 'Eke Nibo Market',
    market_name = 'Eke Nibo Market',
    town = 'Nibo',
    city = NULL,
    lga = 'Awka South',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = false,
    address = 'Eke Market Square, Nibo',
    location = 'Eke Market Square, Nibo',
    latitude = 6.1770,
    longitude = 7.0680
WHERE id = 'mkt_eke_nibo' OR LOWER(name) LIKE '%nibo%';

-- Amawbia Town (Awka South LGA) - NOT Awka town
UPDATE markets
SET 
    name = 'Eke Amawbia Market',
    market_name = 'Eke Amawbia Market',
    town = 'Amawbia',
    city = NULL,
    lga = 'Awka South',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = false,
    address = 'Old Enugu-Onitsha Expressway, Amawbia',
    location = 'Old Enugu-Onitsha Expressway, Amawbia',
    latitude = 6.1985,
    longitude = 7.0515
WHERE id = 'mkt_eke_amawbia' OR LOWER(name) LIKE '%amawbia%';

-- Abagana Town (Njikoka LGA) - NOT Awka
UPDATE markets
SET 
    name = 'Orie Abagana Market',
    market_name = 'Orie Abagana Market',
    town = 'Abagana',
    city = NULL,
    lga = 'Njikoka',
    state = 'Anambra',
    market_day = 'Orie',
    is_daily = false,
    address = 'Abagana Junction, Njikoka',
    location = 'Abagana Junction, Njikoka',
    latitude = 6.1852,
    longitude = 6.9930
WHERE id = 'mkt_orie_abagana' OR LOWER(name) LIKE '%abagana%' OR LOWER(name) LIKE '%agbana%';

-- Onitsha Town (Onitsha North & South / Ogbaru LGAs)
UPDATE markets
SET 
    name = 'Onitsha Main Market',
    market_name = 'Onitsha Main Market',
    town = 'Onitsha',
    city = 'Onitsha',
    lga = 'Onitsha North',
    state = 'Anambra',
    market_day = 'Orie',
    is_daily = true,
    address = 'Bright Street / Main Market Rd, Onitsha',
    location = 'Bright Street, Onitsha',
    latitude = 6.1528,
    longitude = 6.7769
WHERE id = 'mkt_onitsha_main' OR LOWER(name) LIKE '%onitsha main%';

UPDATE markets
SET 
    name = 'Ochanja Market',
    market_name = 'Ochanja Market',
    town = 'Onitsha',
    city = 'Onitsha',
    lga = 'Onitsha South',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = true,
    address = 'Ochanja Roundabout, Fegge, Onitsha',
    location = 'Ochanja Roundabout, Fegge, Onitsha',
    latitude = 6.1362,
    longitude = 6.7845
WHERE id = 'mkt_ochanja_onitsha' OR LOWER(name) LIKE '%ochanja%';

UPDATE markets
SET 
    name = 'Relief Market',
    market_name = 'Relief Market',
    town = 'Onitsha',
    city = 'Onitsha',
    lga = 'Ogbaru',
    state = 'Anambra',
    market_day = 'Afor',
    is_daily = false,
    address = 'Onitsha-Owerri Expressway, Okpoko, Onitsha',
    location = 'Onitsha-Owerri Rd, Okpoko, Ogbaru',
    latitude = 6.1180,
    longitude = 6.7890
WHERE (id = 'mkt_relief_onitsha' OR LOWER(name) LIKE '%relief%') AND state = 'Anambra';

UPDATE markets
SET 
    name = 'Ose Okwodu Market',
    market_name = 'Ose Okwodu Market',
    town = 'Onitsha',
    city = 'Onitsha',
    lga = 'Onitsha North',
    state = 'Anambra',
    market_day = 'Orie',
    is_daily = true,
    address = 'Marine Road, Ose Okwodu, Onitsha',
    location = 'Marine Road, Ose Okwodu, Onitsha',
    latitude = 6.1590,
    longitude = 6.7745
WHERE id = 'mkt_ose_okwodu' OR LOWER(name) LIKE '%ose okwodu%';

-- Nkpor Town (Idemili North LGA) - NOT Onitsha
UPDATE markets
SET 
    name = 'Nkpor Market',
    market_name = 'Nkpor Market',
    town = 'Nkpor',
    city = NULL,
    lga = 'Idemili North',
    state = 'Anambra',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Nkpor Junction, Idemili North',
    location = 'Nkpor Junction, Idemili North',
    latitude = 6.1472,
    longitude = 6.8285
WHERE id = 'mkt_nkpor_onitsha' OR LOWER(name) LIKE '%nkpor%';

-- Ogidi Town (Idemili North LGA) - NOT Onitsha
UPDATE markets
SET 
    name = 'Building Materials Market Ogidi',
    market_name = 'Building Materials Market Ogidi',
    town = 'Ogidi',
    city = NULL,
    lga = 'Idemili North',
    state = 'Anambra',
    market_day = 'Afor',
    is_daily = false,
    address = 'Onitsha-Enugu Expressway, Ogidi',
    location = 'Ogidi, Idemili North',
    latitude = 6.1510,
    longitude = 6.8640
WHERE id = 'mkt_afor_ogidi' OR LOWER(name) LIKE '%ogidi%';

-- Nnewi Town (Nnewi North LGA)
UPDATE markets
SET 
    name = 'Nkwo Nnewi Market',
    market_name = 'Nkwo Nnewi Market',
    town = 'Nnewi',
    city = 'Nnewi',
    lga = 'Nnewi North',
    state = 'Anambra',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Central Market Road, Nnewi',
    location = 'Central Market Road, Nnewi',
    latitude = 6.0194,
    longitude = 6.9174
WHERE id = 'mkt_nkwo_nnewi' OR LOWER(name) LIKE '%nkwo nnewi%';

UPDATE markets
SET 
    name = 'Orie Agbo Market',
    market_name = 'Orie Agbo Market',
    town = 'Nnewi',
    city = 'Nnewi',
    lga = 'Nnewi North',
    state = 'Anambra',
    market_day = 'Orie',
    is_daily = false,
    address = 'Nnewichi, Nnewi',
    location = 'Nnewichi, Nnewi',
    latitude = 6.0350,
    longitude = 6.9230
WHERE id = 'mkt_orie_agbo_nnewi' OR LOWER(name) LIKE '%orie agbo%';

UPDATE markets
SET 
    name = 'Eke Amaobi Market',
    market_name = 'Eke Amaobi Market',
    town = 'Nnewi',
    city = 'Nnewi',
    lga = 'Nnewi North',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = false,
    address = 'Otolo, Nnewi',
    location = 'Otolo, Nnewi',
    latitude = 6.0020,
    longitude = 6.9380
WHERE id = 'mkt_eke_amaobi_nnewi' OR LOWER(name) LIKE '%amaobi%';

UPDATE markets
SET 
    name = 'Motorcycle Spare Parts Market Nnewi',
    market_name = 'Motorcycle Spare Parts Market Nnewi',
    town = 'Nnewi',
    city = 'Nnewi',
    lga = 'Nnewi North',
    state = 'Anambra',
    market_day = 'Afor',
    is_daily = false,
    address = 'Nkwo Triangle, Nnewi',
    location = 'Nkwo Triangle, Nnewi',
    latitude = 6.0170,
    longitude = 6.9150
WHERE id = 'mkt_motor_parts_nnewi' OR LOWER(name) LIKE '%spare parts%nnewi%';

-- Nnobi Town (Idemili South LGA) - NOT Nnewi
UPDATE markets
SET 
    name = 'Afor Nnobi Market',
    market_name = 'Afor Nnobi Market',
    town = 'Nnobi',
    city = NULL,
    lga = 'Idemili South',
    state = 'Anambra',
    market_day = 'Afor',
    is_daily = false,
    address = 'Nnobi-Ekwulobia Rd, Nnobi',
    location = 'Nnobi, Idemili South',
    latitude = 6.0690,
    longitude = 6.9530
WHERE id = 'mkt_afor_nnobi' OR LOWER(name) LIKE '%nnobi%';

-- Ekwulobia Town (Aguata LGA)
UPDATE markets
SET 
    name = 'Eke Ekwulobia Market',
    market_name = 'Eke Ekwulobia Market',
    town = 'Ekwulobia',
    city = NULL,
    lga = 'Aguata',
    state = 'Anambra',
    market_day = 'Eke',
    is_daily = false,
    address = 'Ekwulobia Roundabout, Aguata',
    location = 'Ekwulobia Roundabout, Aguata',
    latitude = 6.0220,
    longitude = 7.0860
WHERE id = 'mkt_eke_ekwulobia' OR LOWER(name) LIKE '%ekwulobia%';

-- 3. Audit and correct ENUGU STATE markets
-- Enugu City (Enugu North & South LGAs)
UPDATE markets
SET 
    name = 'Ogbete Main Market',
    market_name = 'Ogbete Main Market',
    town = 'Enugu',
    city = 'Enugu',
    lga = 'Enugu North',
    state = 'Enugu',
    market_day = 'Eke',
    is_daily = true,
    address = 'Market Road, Holy Ghost Axis, Enugu',
    location = 'Market Road, Enugu',
    latitude = 6.4420,
    longitude = 7.4910
WHERE id = 'mkt_ogbete_enugu' OR LOWER(name) LIKE '%ogbete%';

UPDATE markets
SET 
    name = 'New Market Enugu',
    market_name = 'New Market Enugu',
    town = 'Enugu',
    city = 'Enugu',
    lga = 'Enugu North',
    state = 'Enugu',
    market_day = 'Afor',
    is_daily = false,
    address = 'Ngwo / Milliken Hill Rd, Enugu',
    location = 'Ngwo / Enugu Express, Enugu',
    latitude = 6.4520,
    longitude = 7.4720
WHERE id = 'mkt_new_market_enugu' OR (LOWER(name) LIKE '%new market%' AND state = 'Enugu');

UPDATE markets
SET 
    name = 'Kenyatta Market',
    market_name = 'Kenyatta Market',
    town = 'Enugu',
    city = 'Enugu',
    lga = 'Enugu South',
    state = 'Enugu',
    market_day = 'Orie',
    is_daily = false,
    address = 'Uwani, Kenyatta Street, Enugu',
    location = 'Uwani, Enugu',
    latitude = 6.4250,
    longitude = 7.4980
WHERE id = 'mkt_kenyatta_enugu' OR LOWER(name) LIKE '%kenyatta%';

UPDATE markets
SET 
    name = 'Holy Ghost Market',
    market_name = 'Holy Ghost Market',
    town = 'Enugu',
    city = 'Enugu',
    lga = 'Enugu North',
    state = 'Enugu',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Holy Ghost Railway Terminal Axis, Enugu',
    location = 'Holy Ghost Axis, Enugu',
    latitude = 6.4400,
    longitude = 7.4940
WHERE id = 'mkt_holy_ghost_enugu' OR LOWER(name) LIKE '%holy ghost%';

-- Emene Town (Enugu East LGA) - NOT Enugu capital
UPDATE markets
SET 
    name = 'Orie Emene Market',
    market_name = 'Orie Emene Market',
    town = 'Emene',
    city = NULL,
    lga = 'Enugu East',
    state = 'Enugu',
    market_day = 'Orie',
    is_daily = false,
    address = 'Old Abakaliki Rd, Emene',
    location = 'Old Abakaliki Rd, Emene, Enugu East',
    latitude = 6.4670,
    longitude = 7.5750
WHERE id = 'mkt_orie_emene_enugu' OR LOWER(name) LIKE '%emene%';

-- Awkunanaw Town (Enugu South LGA)
UPDATE markets
SET 
    name = 'Mayor Market / Garriki Awkunanaw',
    market_name = 'Mayor Market / Garriki Awkunanaw',
    town = 'Awkunanaw',
    city = NULL,
    lga = 'Enugu South',
    state = 'Enugu',
    market_day = 'Afor',
    is_daily = false,
    address = 'Garriki, Agbani Road, Awkunanaw',
    location = 'Garriki, Agbani Road, Awkunanaw, Enugu South',
    latitude = 6.3980,
    longitude = 7.5140
WHERE id = 'mkt_garriki_awkunanaw' OR LOWER(name) LIKE '%awkunanaw%' OR LOWER(name) LIKE '%garriki%';

-- Nsukka Town (Nsukka LGA)
UPDATE markets
SET 
    name = 'Ogige Main Market',
    market_name = 'Ogige Main Market',
    town = 'Nsukka',
    city = NULL,
    lga = 'Nsukka',
    state = 'Enugu',
    market_day = 'Orie',
    is_daily = false,
    address = 'University Road, Nsukka',
    location = 'University Road, Nsukka',
    latitude = 6.8580,
    longitude = 7.3940
WHERE id = 'mkt_ogige_nsukka' OR LOWER(name) LIKE '%ogige%' OR LOWER(name) LIKE '%nsukka%';

-- Orba Town (Udenu LGA)
UPDATE markets
SET 
    name = 'Orba International Market',
    market_name = 'Orba International Market',
    town = 'Orba',
    city = NULL,
    lga = 'Udenu',
    state = 'Enugu',
    market_day = 'Afor',
    is_daily = false,
    address = 'Orba Market Square, Udenu',
    location = 'Orba Market Square, Udenu',
    latitude = 6.8790,
    longitude = 7.4620
WHERE id = 'mkt_orba_udenu' OR LOWER(name) LIKE '%orba%';

-- Obollo-Afor Town (Udenu LGA)
UPDATE markets
SET 
    name = 'Obollo-Afor Market',
    market_name = 'Obollo-Afor Market',
    town = 'Obollo-Afor',
    city = NULL,
    lga = 'Udenu',
    state = 'Enugu',
    market_day = 'Afor',
    is_daily = false,
    address = 'Makurdi-Enugu Expressway, Obollo-Afor',
    location = 'Makurdi-Enugu Expressway, Obollo-Afor, Udenu',
    latitude = 6.9180,
    longitude = 7.5180
WHERE id = 'mkt_obollo_afor' OR LOWER(name) LIKE '%obollo%';

-- 4. Audit and correct IMO STATE markets
-- Owerri City (Owerri Municipal LGA)
UPDATE markets
SET 
    name = 'Eke Ukwu Owerri Market',
    market_name = 'Eke Ukwu Owerri Market',
    town = 'Owerri',
    city = 'Owerri',
    lga = 'Owerri Municipal',
    state = 'Imo',
    market_day = 'Eke',
    is_daily = false,
    address = 'Douglas Road, Owerri',
    location = 'Douglas Road, Owerri',
    latitude = 5.4835,
    longitude = 7.0320
WHERE id = 'mkt_ekeonunwa_owerri' OR LOWER(name) LIKE '%eke ukwu%' OR LOWER(name) LIKE '%ekeonunwa%';

UPDATE markets
SET 
    name = 'Relief Market Owerri',
    market_name = 'Relief Market Owerri',
    town = 'Owerri',
    city = 'Owerri',
    lga = 'Owerri Municipal',
    state = 'Imo',
    market_day = 'Orie',
    is_daily = false,
    address = 'Egbu Road, Owerri',
    location = 'Egbu Road, Owerri',
    latitude = 5.4910,
    longitude = 7.0460
WHERE (id = 'mkt_relief_owerri' OR LOWER(name) LIKE '%relief%') AND state = 'Imo';

UPDATE markets
SET 
    name = 'New Market Owerri',
    market_name = 'New Market Owerri',
    town = 'Owerri',
    city = 'Owerri',
    lga = 'Owerri Municipal',
    state = 'Imo',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Rotibi / School Road, Owerri',
    location = 'Rotibi / School Road, Owerri',
    latitude = 5.4850,
    longitude = 7.0280
WHERE id = 'mkt_new_market_owerri' OR (LOWER(name) LIKE '%new market%' AND state = 'Imo');

-- Orlu Town (Orlu LGA) - NOT Owerri
UPDATE markets
SET 
    name = 'International Market Orlu',
    market_name = 'International Market Orlu',
    town = 'Orlu',
    city = NULL,
    lga = 'Orlu',
    state = 'Imo',
    market_day = 'Orie',
    is_daily = false,
    address = 'Owerri-Orlu Road, Orlu',
    location = 'Owerri-Orlu Road, Orlu',
    latitude = 5.7950,
    longitude = 7.0380
WHERE id = 'mkt_intl_orlu' OR LOWER(name) LIKE '%orlu%';

-- Okigwe Town (Okigwe LGA) - NOT Owerri
UPDATE markets
SET 
    name = 'Okigwe Main Market',
    market_name = 'Okigwe Main Market',
    town = 'Okigwe',
    city = NULL,
    lga = 'Okigwe',
    state = 'Imo',
    market_day = 'Eke',
    is_daily = false,
    address = 'Owerri-Enugu Road Junction, Okigwe',
    location = 'Owerri-Enugu Road Junction, Okigwe',
    latitude = 5.8320,
    longitude = 7.3520
WHERE id = 'mkt_okigwe_main' OR LOWER(name) LIKE '%okigwe%';

-- Egbeada Town (Mbaitoli LGA) - NOT Owerri town
UPDATE markets
SET 
    name = 'Egbeada Market',
    market_name = 'Egbeada Market',
    town = 'Egbeada',
    city = NULL,
    lga = 'Mbaitoli',
    state = 'Imo',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Egbeada / Onitsha Rd, Mbaitoli',
    location = 'Egbeada / Onitsha Rd, Mbaitoli',
    latitude = 5.5120,
    longitude = 7.0090
WHERE id = 'mkt_egbeada_owerri' OR LOWER(name) LIKE '%egbeada%';

-- Akabo Town (Ikeduru LGA) - NOT Owerri town
UPDATE markets
SET 
    name = 'Orie Akabo Market',
    market_name = 'Orie Akabo Market',
    town = 'Akabo',
    city = NULL,
    lga = 'Ikeduru',
    state = 'Imo',
    market_day = 'Orie',
    is_daily = false,
    address = 'Okigwe Rd, Akabo, Ikeduru',
    location = 'Okigwe Rd, Akabo, Ikeduru',
    latitude = 5.5580,
    longitude = 7.0820
WHERE id = 'mkt_orie_akabo_owerri' OR LOWER(name) LIKE '%akabo%';

-- Ogbe Town (Ahiazu Mbaise LGA) - NOT Owerri town
UPDATE markets
SET 
    name = 'Afor Ogbe Market',
    market_name = 'Afor Ogbe Market',
    town = 'Ogbe',
    city = NULL,
    lga = 'Ahiazu Mbaise',
    state = 'Imo',
    market_day = 'Afor',
    is_daily = false,
    address = 'Ogbe Town Centre, Ahiazu Mbaise',
    location = 'Ogbe Town Centre, Ahiazu Mbaise',
    latitude = 5.5250,
    longitude = 7.2750
WHERE id = 'mkt_afor_ogbe' OR LOWER(name) LIKE '%afor ogbe%';

-- Oru Town (Ahiazu Mbaise LGA) - NOT Owerri town
UPDATE markets
SET 
    name = 'Afor Oru Market',
    market_name = 'Afor Oru Market',
    town = 'Oru',
    city = NULL,
    lga = 'Ahiazu Mbaise',
    state = 'Imo',
    market_day = 'Afor',
    is_daily = false,
    address = 'Oru, Ahiazu Mbaise',
    location = 'Oru, Ahiazu Mbaise',
    latitude = 5.5180,
    longitude = 7.2600
WHERE id = 'mkt_afor_oru_owerri' OR LOWER(name) LIKE '%afor oru%';

-- 5. Audit and correct ABIA STATE markets
-- Aba Town (Aba North & Aba South LGAs)
UPDATE markets
SET 
    name = 'Ariaria International Market',
    market_name = 'Ariaria International Market',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba North',
    state = 'Abia',
    market_day = 'Eke',
    is_daily = true,
    address = 'Faulks Road, Ariaria, Aba',
    location = 'Faulks Road, Ariaria, Aba',
    latitude = 5.1320,
    longitude = 7.3390
WHERE id = 'mkt_ariaria_aba' OR LOWER(name) LIKE '%ariaria%';

UPDATE markets
SET 
    name = 'Ekeoha Shopping Centre',
    market_name = 'Ekeoha Shopping Centre',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba South',
    state = 'Abia',
    market_day = 'Eke',
    is_daily = false,
    address = 'Aba-Owerri Rd, Aba',
    location = 'Aba-Owerri Rd, Aba',
    latitude = 5.1180,
    longitude = 7.3620
WHERE id = 'mkt_ekeoha_aba' OR LOWER(name) LIKE '%ekeoha%';

UPDATE markets
SET 
    name = 'Ngwa Road Market',
    market_name = 'Ngwa Road Market',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba South',
    state = 'Abia',
    market_day = 'Orie',
    is_daily = false,
    address = 'Ngwa Road, Aba',
    location = 'Ngwa Road, Aba',
    latitude = 5.1050,
    longitude = 7.3710
WHERE id = 'mkt_ngwa_road_aba' OR LOWER(name) LIKE '%ngwa road%';

UPDATE markets
SET 
    name = 'New Market Aba',
    market_name = 'New Market Aba',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba South',
    state = 'Abia',
    market_day = 'Afor',
    is_daily = false,
    address = 'New Market Square, Aba',
    location = 'New Market Square, Aba',
    latitude = 5.1120,
    longitude = 7.3580
WHERE id = 'mkt_new_market_aba' OR (LOWER(name) LIKE '%new market%' AND state = 'Abia');

UPDATE markets
SET 
    name = 'Cemetery Market',
    market_name = 'Cemetery Market',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba South',
    state = 'Abia',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Cemetery Road, Aba',
    location = 'Cemetery Road, Aba',
    latitude = 5.1220,
    longitude = 7.3780
WHERE id = 'mkt_cemetery_aba' OR LOWER(name) LIKE '%cemetery%';

UPDATE markets
SET 
    name = 'Ahia Ohuru Market',
    market_name = 'Ahia Ohuru Market',
    town = 'Aba',
    city = 'Aba',
    lga = 'Aba South',
    state = 'Abia',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Ngwa Road / Ahia Ohuru, Aba',
    location = 'Ngwa Road / Ahia Ohuru, Aba',
    latitude = 5.1040,
    longitude = 7.3680
WHERE id = 'mkt_ahia_ohuru' OR LOWER(name) LIKE '%ahia ohuru%';

-- Umuahia Town (Umuahia North LGA)
UPDATE markets
SET 
    name = 'Orie Umuahia / Relief Market',
    market_name = 'Orie Umuahia / Relief Market',
    town = 'Umuahia',
    city = 'Umuahia',
    lga = 'Umuahia North',
    state = 'Abia',
    market_day = 'Orie',
    is_daily = false,
    address = 'Ubani Ibeku Modern Market, Umuahia',
    location = 'Ubani Ibeku, Umuahia',
    latitude = 5.4850,
    longitude = 7.5250
WHERE id = 'mkt_umuahia_ubani' OR LOWER(name) LIKE '%ubani%';

UPDATE markets
SET 
    name = 'Isi Gate Market',
    market_name = 'Isi Gate Market',
    town = 'Umuahia',
    city = 'Umuahia',
    lga = 'Umuahia North',
    state = 'Abia',
    market_day = 'Eke',
    is_daily = false,
    address = 'Isi Gate Central, Umuahia',
    location = 'Isi Gate Central, Umuahia',
    latitude = 5.5280,
    longitude = 7.4960
WHERE id = 'mkt_isi_gate_umuahia' OR LOWER(name) LIKE '%isi gate%';

UPDATE markets
SET 
    name = 'Orie Ugba Market',
    market_name = 'Orie Ugba Market',
    town = 'Umuahia',
    city = 'Umuahia',
    lga = 'Umuahia North',
    state = 'Abia',
    market_day = 'Orie',
    is_daily = false,
    address = 'Ugba Junction, Umuahia',
    location = 'Ugba Junction, Umuahia',
    latitude = 5.5340,
    longitude = 7.4870
WHERE id = 'mkt_orie_ugba_umuahia' OR LOWER(name) LIKE '%orie ugba%';

-- Ubakala Town (Umuahia South LGA) - NOT Umuahia town
UPDATE markets
SET 
    name = 'Apumiri Market Ubakala',
    market_name = 'Apumiri Market Ubakala',
    town = 'Ubakala',
    city = NULL,
    lga = 'Umuahia South',
    state = 'Abia',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Apumiri Market Square, Ubakala',
    location = 'Ubakala, Umuahia South',
    latitude = 5.4610,
    longitude = 7.4760
WHERE id = 'mkt_apumiri_umuahia' OR LOWER(name) LIKE '%apumiri%' OR LOWER(name) LIKE '%ubakala%';

-- 6. Audit and correct EBONYI STATE markets
-- Abakaliki Town (Abakaliki & Ebonyi LGAs)
UPDATE markets
SET 
    name = 'Abakaliki Main Market',
    market_name = 'Abakaliki Main Market',
    town = 'Abakaliki',
    city = 'Abakaliki',
    lga = 'Abakaliki',
    state = 'Ebonyi',
    market_day = 'Eke',
    is_daily = false,
    address = 'Ogoja Road, Abakaliki',
    location = 'Ogoja Road, Abakaliki',
    latitude = 6.3260,
    longitude = 8.1140
WHERE id = 'mkt_abakpa_abakaliki' OR LOWER(name) LIKE '%abakpa%';

UPDATE markets
SET 
    name = 'International Market Abakaliki',
    market_name = 'International Market Abakaliki',
    town = 'Abakaliki',
    city = 'Abakaliki',
    lga = 'Abakaliki',
    state = 'Ebonyi',
    market_day = 'Nkwo',
    is_daily = false,
    address = 'Enugu-Abakaliki Expressway, Abakaliki',
    location = 'Enugu-Abakaliki Expressway, Abakaliki',
    latitude = 6.3450,
    longitude = 8.0980
WHERE id = 'mkt_intl_abakaliki' OR (LOWER(name) LIKE '%international market%' AND state = 'Ebonyi');

UPDATE markets
SET 
    name = 'Kpirikpiri Market',
    market_name = 'Kpirikpiri Market',
    town = 'Abakaliki',
    city = 'Abakaliki',
    lga = 'Ebonyi',
    state = 'Ebonyi',
    market_day = 'Orie',
    is_daily = false,
    address = 'Old Enugu Road, Kpirikpiri, Abakaliki',
    location = 'Kpirikpiri Ring Road, Ebonyi LGA',
    latitude = 6.3120,
    longitude = 8.1280
WHERE id = 'mkt_kpirikpiri_ebonyi' OR LOWER(name) LIKE '%kpirikpiri%';

-- Afikpo Town (Afikpo North LGA) - NOT Abakaliki
UPDATE markets
SET 
    name = 'Eke Afikpo Market',
    market_name = 'Eke Afikpo Market',
    town = 'Afikpo',
    city = NULL,
    lga = 'Afikpo North',
    state = 'Ebonyi',
    market_day = 'Eke',
    is_daily = false,
    address = 'Eke Market Square, Afikpo',
    location = 'Eke Market Square, Afikpo, Ebonyi',
    latitude = 5.8920,
    longitude = 7.9360
WHERE id = 'mkt_eke_afikpo' OR LOWER(name) LIKE '%afikpo%';

-- Imoha Town (Ezza North LGA) - NOT Abakaliki
UPDATE markets
SET 
    name = 'Eke Imoha Market',
    market_name = 'Eke Imoha Market',
    town = 'Imoha',
    city = NULL,
    lga = 'Ezza North',
    state = 'Ebonyi',
    market_day = 'Eke',
    is_daily = false,
    address = 'Imoha Market Square, Ezza North',
    location = 'Imoha, Ezza North',
    latitude = 6.2740,
    longitude = 8.0120
WHERE id = 'mkt_eke_imoha_abakaliki' OR LOWER(name) LIKE '%imoha%';

-- =========================================================================
-- End of Migration Script
-- =========================================================================
