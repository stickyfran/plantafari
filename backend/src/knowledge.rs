use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StageOptimalParams {
    pub stage: &'static str,
    pub label: &'static str,
    pub temp_day_min: f64,
    pub temp_day_max: f64,
    pub temp_night_min: f64,
    pub temp_night_max: f64,
    pub rh_min: f64,
    pub rh_max: f64,
    pub vpd_min: f64,
    pub vpd_max: f64,
    pub ec_min: f64,
    pub ec_max: f64,
    pub ppfd_min: f64,
    pub ppfd_max: f64,
    pub dli_min: f64,
    pub dli_max: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PestGuideEntry {
    pub id: &'static str,
    pub name: &'static str,
    pub category: &'static str, // "plaga" | "hongo" | "carencia"
    pub symptoms: &'static str,
    pub treatments: &'static str,
    pub allowed_in_flower: bool,
    pub apply_every_days: i64,
    pub cycles: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrainCatalogEntry {
    pub name: &'static str,
    pub breeder: &'static str,
    pub plant_type: &'static str, // fotoperiodica | automatica | fast
    pub dominance: &'static str,  // indica | sativa | hibrida
    pub flower_weeks: i64,
}

pub fn stage_optimal_params() -> Vec<StageOptimalParams> {
    vec![
        StageOptimalParams {
            stage: "germinacion",
            label: "Germinación / Plántula",
            temp_day_min: 22.0, temp_day_max: 26.0,
            temp_night_min: 20.0, temp_night_max: 23.0,
            rh_min: 70.0, rh_max: 85.0,
            vpd_min: 0.4, vpd_max: 0.8,
            ec_min: 0.3, ec_max: 0.6,
            ppfd_min: 150.0, ppfd_max: 300.0,
            dli_min: 10.0, dli_max: 18.0,
        },
        StageOptimalParams {
            stage: "esqueje",
            label: "Esqueje / Clon",
            temp_day_min: 22.0, temp_day_max: 25.0,
            temp_night_min: 20.0, temp_night_max: 23.0,
            rh_min: 75.0, rh_max: 90.0,
            vpd_min: 0.4, vpd_max: 0.75,
            ec_min: 0.4, ec_max: 0.8,
            ppfd_min: 100.0, ppfd_max: 250.0,
            dli_min: 8.0, dli_max: 15.0,
        },
        StageOptimalParams {
            stage: "vegetacion",
            label: "Vegetación",
            temp_day_min: 22.0, temp_day_max: 28.0,
            temp_night_min: 18.0, temp_night_max: 23.0,
            rh_min: 55.0, rh_max: 70.0,
            vpd_min: 0.8, vpd_max: 1.2,
            ec_min: 0.8, ec_max: 1.4,
            ppfd_min: 400.0, ppfd_max: 650.0,
            dli_min: 25.0, dli_max: 40.0,
        },
        StageOptimalParams {
            stage: "pre_flora",
            label: "Pre-flora (Stretch)",
            temp_day_min: 21.0, temp_day_max: 27.0,
            temp_night_min: 18.0, temp_night_max: 22.0,
            rh_min: 50.0, rh_max: 62.0,
            vpd_min: 1.0, vpd_max: 1.35,
            ec_min: 1.2, ec_max: 1.7,
            ppfd_min: 600.0, ppfd_max: 800.0,
            dli_min: 30.0, dli_max: 42.0,
        },
        StageOptimalParams {
            stage: "floracion",
            label: "Floración",
            temp_day_min: 20.0, temp_day_max: 26.0,
            temp_night_min: 17.0, temp_night_max: 21.0,
            rh_min: 40.0, rh_max: 55.0,
            vpd_min: 1.2, vpd_max: 1.6,
            ec_min: 1.4, ec_max: 2.2,
            ppfd_min: 700.0, ppfd_max: 1050.0,
            dli_min: 35.0, dli_max: 50.0,
        },
        StageOptimalParams {
            stage: "lavado",
            label: "Lavado de raíces (Flush)",
            temp_day_min: 18.0, temp_day_max: 24.0,
            temp_night_min: 15.0, temp_night_max: 20.0,
            rh_min: 38.0, rh_max: 48.0,
            vpd_min: 1.2, vpd_max: 1.6,
            ec_min: 0.0, ec_max: 0.4,
            ppfd_min: 600.0, ppfd_max: 900.0,
            dli_min: 28.0, dli_max: 42.0,
        },
        StageOptimalParams {
            stage: "secado",
            label: "Secado",
            temp_day_min: 17.0, temp_day_max: 21.0,
            temp_night_min: 16.0, temp_night_max: 20.0,
            rh_min: 55.0, rh_max: 62.0,
            vpd_min: 0.75, vpd_max: 1.0,
            ec_min: 0.0, ec_max: 0.0,
            ppfd_min: 0.0, ppfd_max: 0.0,
            dli_min: 0.0, dli_max: 0.0,
        },
        StageOptimalParams {
            stage: "curado",
            label: "Curado",
            temp_day_min: 16.0, temp_day_max: 21.0,
            temp_night_min: 16.0, temp_night_max: 21.0,
            rh_min: 58.0, rh_max: 65.0,
            vpd_min: 0.7, vpd_max: 0.95,
            ec_min: 0.0, ec_max: 0.0,
            ppfd_min: 0.0, ppfd_max: 0.0,
            dli_min: 0.0, dli_max: 0.0,
        },
    ]
}

pub fn params_for_stage(stage: &str) -> StageOptimalParams {
    stage_optimal_params()
        .into_iter()
        .find(|p| p.stage == stage)
        .unwrap_or_else(|| stage_optimal_params().into_iter().nth(2).unwrap())
}

pub fn substrate_ph_range(substrate: &str) -> (f64, f64) {
    match substrate {
        "coco" => (5.5, 6.2),
        "hidro" => (5.5, 6.0),
        "living_soil" => (6.2, 7.0),
        _ => (6.0, 6.8), // tierra, light_mix, all_mix, inerte
    }
}

/// VPD in kPa using Tetens formula with leaf temperature offset (under LED typically -1.5°C)
pub fn calc_vpd_kpa(air_temp_c: f64, rh_pct: f64, leaf_offset_c: f64) -> f64 {
    let leaf_temp = air_temp_c + leaf_offset_c;
    let svp_leaf = 0.61078 * ((17.27 * leaf_temp) / (leaf_temp + 237.3)).exp();
    let svp_air = 0.61078 * ((17.27 * air_temp_c) / (air_temp_c + 237.3)).exp();
    let avp = svp_air * (rh_pct.clamp(0.0, 100.0) / 100.0);
    let vpd = (svp_leaf - avp).max(0.0);
    (vpd * 100.0).round() / 100.0
}

/// DLI (mol/m²/day) = PPFD * hours * 3600 / 1_000_000
pub fn calc_dli(ppfd: f64, light_hours: f64) -> f64 {
    let dli = (ppfd.max(0.0) * light_hours.max(0.0) * 3600.0) / 1_000_000.0;
    (dli * 10.0).round() / 10.0
}

/// Suggested watering volume in ml based on pot liters, pot type, and stage
pub fn estimate_watering_ml(pot_liters: f64, pot_type: &str, stage: &str) -> i64 {
    let base_pct = match stage {
        "germinacion" | "esqueje" => 0.08,
        "vegetacion" => 0.13,
        "pre_flora" | "floracion" => 0.17,
        "lavado" => 0.25,
        _ => 0.12,
    };
    let pot_mult = match pot_type {
        "geotextil" | "airpot" => 1.1,
        _ => 1.0,
    };
    ((pot_liters.max(0.5) * 1000.0 * base_pct * pot_mult) / 50.0).round() as i64 * 50
}

pub fn is_flowering_stage(stage: &str) -> bool {
    matches!(stage, "pre_flora" | "floracion" | "lavado")
}

pub fn pest_guide() -> Vec<PestGuideEntry> {
    vec![
        PestGuideEntry {
            id: "hormigas",
            name: "Hormigas cortadoras / negras",
            category: "plaga",
            symptoms: "Cortes limpios en hojas de la noche a la mañana, caminos en tallo o borde de maceta.",
            treatments: "Tierra de diatomeas seca en borde/base de maceta, barrera física (algodón o gel), arroz partido fuera del cultivo.",
            allowed_in_flower: true,
            apply_every_days: 5,
            cycles: 3,
        },
        PestGuideEntry {
            id: "trips",
            name: "Trips",
            category: "plaga",
            symptoms: "Manchitas plateadas/brillantes en haz de hojas y puntitos negros (excrementos).",
            treatments: "Jabón potásico + Aceite de Neem (solo vege), Beauveria bassiana, trampas cromáticas azules.",
            allowed_in_flower: false,
            apply_every_days: 4,
            cycles: 3,
        },
        PestGuideEntry {
            id: "aranuela",
            name: "Arañuela roja",
            category: "plaga",
            symptoms: "Punteado amarillento fino en hojas, telarañas finas en envés o puntas con calor seco.",
            treatments: "Bajar temperatura y subir humedad, Jabón potásico + Neem (solo vege), Abamectina solo en vege temprana, depredadores Phytoseiulus.",
            allowed_in_flower: false,
            apply_every_days: 3,
            cycles: 4,
        },
        PestGuideEntry {
            id: "mosca_blanca",
            name: "Mosca blanca",
            category: "plaga",
            symptoms: "Pequeñas moscas blancas al sacudir la planta, melaza pegajosa en el envés.",
            treatments: "Trampas cromáticas amarillas, Jabón potásico (solo vege/pre-flora temprana), Beauveria bassiana.",
            allowed_in_flower: false,
            apply_every_days: 4,
            cycles: 3,
        },
        PestGuideEntry {
            id: "mosca_sustrato",
            name: "Mosca del sustrato (Sciaridae)",
            category: "plaga",
            symptoms: "Mosquitas negras caminando sobre sustrato húmedo, larvas dañan raíces jóvenes.",
            treatments: "Dejar secar capa superior del sustrato, Tierra de diatomeas seca arriba, Bacillus thuringiensis israelensis (BTI), trampas amarillas.",
            allowed_in_flower: true,
            apply_every_days: 5,
            cycles: 3,
        },
        PestGuideEntry {
            id: "pulgones",
            name: "Pulgones",
            category: "plaga",
            symptoms: "Colonias verdes/negras en brotes tiernos y tallos, hojas enrolladas, presencia de hormigas.",
            treatments: "Jabón potásico, extracción manual, mariquitas (vaquitas de San Antonio).",
            allowed_in_flower: false,
            apply_every_days: 4,
            cycles: 3,
        },
        PestGuideEntry {
            id: "oidio",
            name: "Oídio (Mildiu polvoroso)",
            category: "hongo",
            symptoms: "Polvo blanco similar a harina sobre hojas, aparece con humedad alta y poca ventilación.",
            treatments: "Mejorar extracción y ventilación, bicarbonato de potasio o propóleo/cola de caballo (preventivo), retirar hojas muy afectadas.",
            allowed_in_flower: true,
            apply_every_days: 4,
            cycles: 3,
        },
        PestGuideEntry {
            id: "botrytis",
            name: "Botrytis (Moho gris en cogollo)",
            category: "hongo",
            symptoms: "Hojas de azúcar marchitas/marrones que salen fácil al tirar, moho gris interno en cogollos densos.",
            treatments: "Cortar y desechar zona afectada con margen inmediato, bajar HR debajo de 45%, aumentar circulación de aire.",
            allowed_in_flower: true,
            apply_every_days: 1,
            cycles: 1,
        },
        PestGuideEntry {
            id: "carencia_n",
            name: "Carencia de Nitrógeno (N)",
            category: "carencia",
            symptoms: "Amarillamiento uniforme empezando por las hojas más viejas/bajas hacia arriba.",
            treatments: "Verificar pH de riego (6.0-6.5 en tierra), aportar fertilizante base de vegetación o humus de lombriz.",
            allowed_in_flower: true,
            apply_every_days: 7,
            cycles: 2,
        },
        PestGuideEntry {
            id: "carencia_calmag",
            name: "Carencia de Calcio / Magnesio (CalMag)",
            category: "carencia",
            symptoms: "Manchas óxido/marrón (Ca) o clorosis intervenal en hojas medias (Mg). Muy común bajo LED potente o coco.",
            treatments: "Suplementar CalMag 1-2 ml/L y ajustar pH (en tierra Ca se absorbe mejor a 6.2-6.5).",
            allowed_in_flower: true,
            apply_every_days: 5,
            cycles: 2,
        },
        PestGuideEntry {
            id: "bloqueo_ph",
            name: "Bloqueo de nutrientes por pH / sales",
            category: "carencia",
            symptoms: "Múltiples carencias simultáneas pese a fertilizar, puntas quemadas y EC de drenaje muy alta.",
            treatments: "Medir pH y EC del drenaje; hacer riego abundante con agua a pH correcto hasta bajar EC.",
            allowed_in_flower: true,
            apply_every_days: 3,
            cycles: 1,
        },
    ]
}

pub fn strain_catalog() -> Vec<StrainCatalogEntry> {
    vec![
        StrainCatalogEntry { name: "Gorilla Glue #4 (GG4)", breeder: "BSF / Original", plant_type: "fotoperiodica", dominance: "hibrida", flower_weeks: 9 },
        StrainCatalogEntry { name: "Moby Dick", breeder: "Dinafem / BSF", plant_type: "fotoperiodica", dominance: "sativa", flower_weeks: 10 },
        StrainCatalogEntry { name: "Critical + 2.0", breeder: "Dinafem", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 8 },
        StrainCatalogEntry { name: "Gelato #33", breeder: "Cookie Fam", plant_type: "fotoperiodica", dominance: "hibrida", flower_weeks: 9 },
        StrainCatalogEntry { name: "Girl Scout Cookies", breeder: "BSF / Barney's", plant_type: "fotoperiodica", dominance: "hibrida", flower_weeks: 9 },
        StrainCatalogEntry { name: "OG Kush", breeder: "RQS / Dinafem", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 8 },
        StrainCatalogEntry { name: "Amnesia Haze", breeder: "RQS / Soma", plant_type: "fotoperiodica", dominance: "sativa", flower_weeks: 11 },
        StrainCatalogEntry { name: "Wedding Cake", breeder: "Barney's Farm", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 9 },
        StrainCatalogEntry { name: "Zkittlez", breeder: "3rd Gen / BSF", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 8 },
        StrainCatalogEntry { name: "Northern Lights", breeder: "Sensi Seeds", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 8 },
        StrainCatalogEntry { name: "Super Lemon Haze", breeder: "Green House", plant_type: "fotoperiodica", dominance: "sativa", flower_weeks: 10 },
        StrainCatalogEntry { name: "Mimosa Evo", breeder: "Barney's Farm", plant_type: "fotoperiodica", dominance: "hibrida", flower_weeks: 9 },
        StrainCatalogEntry { name: "Runtz Muffin", breeder: "Barney's Farm", plant_type: "fotoperiodica", dominance: "indica", flower_weeks: 9 },
        StrainCatalogEntry { name: "Green Poison F1 Fast", breeder: "Sweet Seeds", plant_type: "fast", dominance: "indica", flower_weeks: 7 },
        StrainCatalogEntry { name: "Cream Caramel Auto", breeder: "Sweet Seeds", plant_type: "automatica", dominance: "indica", flower_weeks: 8 },
        StrainCatalogEntry { name: "Gorilla Auto", breeder: "FastBuds", plant_type: "automatica", dominance: "hibrida", flower_weeks: 9 },
        StrainCatalogEntry { name: "Sour Diesel", breeder: "Reserva Privada", plant_type: "fotoperiodica", dominance: "sativa", flower_weeks: 10 },
        StrainCatalogEntry { name: "White Widow", breeder: "Dutch Passion", plant_type: "fotoperiodica", dominance: "hibrida", flower_weeks: 8 },
        StrainCatalogEntry { name: "Tropicanna Poison F1", breeder: "Sweet Seeds", plant_type: "fast", dominance: "indica", flower_weeks: 7 },
        StrainCatalogEntry { name: "Desfrán", breeder: "Dutch Passion", plant_type: "fotoperiodica", dominance: "sativa", flower_weeks: 10 },
    ]
}
