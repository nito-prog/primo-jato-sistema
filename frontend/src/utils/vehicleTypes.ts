export const VEHICLE_TYPE_OPTIONS = [
  { id: 'CARRO', label: 'Carro', short: 'CARRO', icon: 'directions_car' },
  { id: 'SUV', label: 'SUV', short: 'SUV', icon: 'directions_car' },
  { id: 'PICAPE', label: 'Picape / Caminhonete', short: 'PICAPE', icon: 'airport_shuttle' },
  { id: 'MOTO', label: 'Moto', short: 'MOTO', icon: 'two_wheeler' },
  { id: 'VAN', label: 'Van', short: 'VAN', icon: 'airport_shuttle' },
  { id: 'FURGAO', label: 'Furgão', short: 'FURGÃO', icon: 'local_shipping' },
  { id: 'CAMINHAO', label: 'Caminhão', short: 'CAMINHÃO', icon: 'local_shipping' },
  { id: 'ONIBUS', label: 'Ônibus / Micro-ônibus', short: 'ÔNIBUS', icon: 'directions_bus' },
  { id: 'UTILITARIO', label: 'Utilitário', short: 'UTILITÁRIO', icon: 'local_shipping' },
  { id: 'OUTROS', label: 'Outros', short: 'OUTROS', icon: 'commute' },
] as const;

export function getVehicleTypeLabel(typeId?: string | null): string {
  if (!typeId) return 'Carro';
  const found = VEHICLE_TYPE_OPTIONS.find((t) => t.id === typeId.toUpperCase());
  return found ? found.label : typeId;
}

export function getVehicleTypeShort(typeId?: string | null): string {
  if (!typeId) return 'CARRO';
  const found = VEHICLE_TYPE_OPTIONS.find((t) => t.id === typeId.toUpperCase());
  return found ? found.short : typeId.toUpperCase();
}
