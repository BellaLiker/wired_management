
import api from "./api";

// Get MikroTik system status
export const getMikrotikStatus = async () => {
    const response = await api.get("/network/mikrotik/status");
    return response.data;
};

// Get all MikroTik interfaces
export const getMikrotikInterfaces = async () => {
    const response = await api.get("/network/mikrotik/interfaces");
    return response.data;
};

// Get interface traffic
export const getMikrotikTraffic = async (interfaceName) => {
    const response = await api.get("/network/mikrotik/traffic", {
        params: {
            interface: interfaceName
        }
    });

    return response.data;
};
