-- Safe cleanup migration: removes ONLY the 17 invented fake seed stalls and their products.
-- Explicitly preserves real stalls such as Glory's Fresh Smoothies ('stall_glory_smoothies_awka'),
-- Oba Chidi Building Depot ('stall_chidi_hardware_nnewi'), and all real vendor/admin-created stalls.
-- Review and run in your Supabase SQL Editor.

BEGIN;

-- 1. Delete products belonging ONLY to the fake seed stalls
DELETE FROM public.products
WHERE stall_id IN (
  'stall_mama_nkechi_awka',
  'stall_amenyi_awka_produce',
  'stall_sample_awka_meat_fish',
  'stall_mama_joy_onitsha',
  'stall_ochanja_onitsha',
  'stall_ogidi_provisions_hub',
  'stall_nnewi_spares_hub',
  'stall_ogbete_enugu_fresh',
  'stall_emene_enugu_foods',
  'stall_ada_spices_owerri',
  'stall_relief_owerri_groceries',
  'stall_aba_textiles_electronics',
  'stall_ekeoha_aba_fashion',
  'stall_ubani_umuahia_farm',
  'stall_isi_gate_umuahia_mart',
  'stall_ebonyi_rice_abakaliki',
  'stall_kpirikpiri_ebonyi_yams'
);

-- 2. Delete the 17 fake seed stalls themselves
DELETE FROM public.stalls
WHERE id IN (
  'stall_mama_nkechi_awka',
  'stall_amenyi_awka_produce',
  'stall_sample_awka_meat_fish',
  'stall_mama_joy_onitsha',
  'stall_ochanja_onitsha',
  'stall_ogidi_provisions_hub',
  'stall_nnewi_spares_hub',
  'stall_ogbete_enugu_fresh',
  'stall_emene_enugu_foods',
  'stall_ada_spices_owerri',
  'stall_relief_owerri_groceries',
  'stall_aba_textiles_electronics',
  'stall_ekeoha_aba_fashion',
  'stall_ubani_umuahia_farm',
  'stall_isi_gate_umuahia_mart',
  'stall_ebonyi_rice_abakaliki',
  'stall_kpirikpiri_ebonyi_yams'
);

COMMIT;
