export interface GeofenceResponse {
  child_location: {
    lat: number;
    lon: number;
    timestamp: string;
  };
  safe_zone_config: {
    name: string;
    radius: number;
    lat: number;
    lon: number;
  } | null;
  safety_status: {
    status: string;
    is_safe: boolean;
    last_updated: string;
    alert_message: string;
  };
  alert_status: string;
}
