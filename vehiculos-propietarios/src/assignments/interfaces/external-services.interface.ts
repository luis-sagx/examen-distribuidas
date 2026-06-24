export interface UserClientDto {
  id_person: string;
  username: string;
  active: boolean;
}

export interface VehicleClientDto {
  id: string;
  plate: string;
  active: boolean;
  tipo: string;
  clasification: string;
}
