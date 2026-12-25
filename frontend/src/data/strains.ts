import type { PlantStage } from '../types';

export interface StrainPreset {
  name: string;
  breeder: string;
  plant_type: 'hibrida' | 'indica' | 'sativa' | 'automatica';
}

export const POPULAR_STRAINS: StrainPreset[] = [
  { name: 'Gorilla Glue #4 (GG4)', breeder: 'GG Strains', plant_type: 'hibrida' },
  { name: 'OG Kush', breeder: 'Dinafem / RQS', plant_type: 'hibrida' },
  { name: 'Gelato #33', breeder: 'Cookie Fam', plant_type: 'hibrida' },
  { name: 'Wedding Cake', breeder: 'Seed Junky', plant_type: 'hibrida' },
  { name: 'Zkittlez', breeder: '3rd Gen Family', plant_type: 'indica' },
  { name: 'Runtz', breeder: 'Cookies', plant_type: 'hibrida' },
  { name: 'Girl Scout Cookies (GSC)', breeder: 'Cookies', plant_type: 'hibrida' },
  { name: 'Amnesia Haze', breeder: 'Soma / RQS', plant_type: 'sativa' },
  { name: 'Super Lemon Haze', breeder: 'Green House', plant_type: 'sativa' },
  { name: 'White Widow', breeder: 'Green House', plant_type: 'hibrida' },
  { name: 'Northern Lights', breeder: 'Sensi Seeds', plant_type: 'indica' },
  { name: 'Blue Dream', breeder: 'Humboldt', plant_type: 'hibrida' },
  { name: 'Sour Diesel', breeder: 'Classic', plant_type: 'sativa' },
  { name: 'Critical + 2.0', breeder: 'Dinafem', plant_type: 'indica' },
  { name: 'Skunk #1', breeder: 'Sensi Seeds', plant_type: 'hibrida' },
  { name: 'AK-47', breeder: 'Serious Seeds', plant_type: 'hibrida' },
  { name: 'Moby Dick', breeder: 'Dinafem', plant_type: 'sativa' },
  { name: 'Bubba Kush', breeder: 'Classic', plant_type: 'indica' },
  { name: 'Granddaddy Purple', breeder: 'Ken Estes', plant_type: 'indica' },
  { name: 'Bruce Banner', breeder: 'Dark Horse', plant_type: 'hibrida' },
  { name: 'Mimosa', breeder: 'Symbiotic Genetics', plant_type: 'hibrida' },
  { name: 'Tropicana Cookies', breeder: 'Oni Seed Co', plant_type: 'sativa' },
  { name: 'Mac 1', breeder: 'Capulator', plant_type: 'hibrida' },
  { name: 'Lemon Tree', breeder: 'Barneys Farm', plant_type: 'hibrida' },
  { name: 'Purple Punch', breeder: 'Symbiotic Genetics', plant_type: 'indica' },
  { name: 'Do-Si-Dos', breeder: 'Archive Seed Bank', plant_type: 'indica' },
  { name: 'Strawberry Cough', breeder: 'Dutch Passion', plant_type: 'sativa' },
  { name: 'Jack Herer', breeder: 'Sensi Seeds', plant_type: 'sativa' },
  { name: 'Chemdawg', breeder: 'Classic', plant_type: 'hibrida' },
  { name: 'Green Crack', breeder: 'Humboldt', plant_type: 'sativa' },
  { name: 'Tangie', breeder: 'DNA Genetics', plant_type: 'sativa' },
  { name: 'Blackberry Auto', breeder: 'FastBuds', plant_type: 'automatica' },
  { name: 'Gorilla Cookies Auto', breeder: 'FastBuds', plant_type: 'automatica' },
  { name: 'Sweet Gelato Auto', breeder: 'Sweet Seeds', plant_type: 'automatica' },
  { name: 'Desfrán', breeder: 'Dutch Passion', plant_type: 'sativa' },
  { name: 'Lebron Haze', breeder: 'BSF Seeds', plant_type: 'sativa' },
];

export const DEFAULT_STAGE_LABELS: Record<PlantStage, string> = {
  germinacion: 'Germinación',
  esqueje: 'Esqueje',
  vegetacion: 'Vegetación',
  pre_flora: 'Pre-flora',
  floracion: 'Floración',
  lavado: 'Lavado',
  secado: 'Secado',
  curado: 'Curado',
  cosechada: 'Cosechada',
};
