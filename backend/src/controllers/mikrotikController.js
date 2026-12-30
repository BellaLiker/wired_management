
const mikrotik = require("../services/mikrotikRestClient");

// ==========================================
// 1. GET MIKROTIK SYSTEM STATUS
// ==========================================
async function getStatus(req, res) {
    try {
        const [identity, resource] = await Promise.all([
            mikrotik.getIdentity(),
            mikrotik.getResource()
        ]);

        res.status(200).json({
            success: true,
            message: "MikroTik is connected",
            data: {
                identity: identity.name,
                version: resource.version,
                uptime: resource.uptime,
                cpuLoad: Number(resource["cpu-load"]),
                freeMemory: Number(resource["free-memory"]),
                totalMemory: Number(resource["total-memory"]),
                freeHddSpace: Number(resource["free-hdd-space"]),
                totalHddSpace: Number(resource["total-hdd-space"])
            }
        });

    } catch (error) {
        console.error("MikroTik monitoring error:", error.message);

        res.status(503).json({
            success: false,
            message: "MikroTik is unavailable"
        });
    }
}

// ==========================================
// 2. GET ALL MIKROTIK INTERFACES
// ==========================================
async function getInterfaces(req, res) {
    try {
        const interfaces = await mikrotik.getInterfaces();

        const formattedInterfaces = interfaces.map((item) => ({
            id: item[".id"],
            name: item.name,
            type: item.type,
            macAddress: item["mac-address"] || null,
            running: item.running === "true",
            disabled: item.disabled === "true",
            mtu: item.mtu || null,
            actualMtu: item["actual-mtu"] || null
        }));

        res.status(200).json({
            success: true,
            message: "MikroTik interfaces retrieved successfully",
            total: formattedInterfaces.length,
            data: formattedInterfaces
        });

    } catch (error) {
        console.error("MikroTik interface error:", error.message);

        res.status(503).json({
            success: false,
            message: "Unable to retrieve MikroTik interfaces"
        });
    }
}

// ==========================================
// 3. GET INTERFACE TRAFFIC
// ==========================================

async function getTraffic(req, res) {
    try {
        // 1. Get interface name from query
        const interfaceName = req.query.interface;

        // 2. Validate interface parameter
        if (!interfaceName || typeof interfaceName !== "string") {
            return res.status(400).json({
                success: false,
                message: "Interface name is required",
                example: "/api/network/mikrotik/traffic?interface=ether1"
            });
        }

        // 3. Get all MikroTik interfaces
        const interfaces = await mikrotik.getInterfaces();

        // 4. Check whether requested interface exists
        const selectedInterface = interfaces.find(
            (item) => item.name === interfaceName
        );

        if (!selectedInterface) {
            return res.status(404).json({
                success: false,
                message: "Interface not found"
            });
        }

        // 5. Get live interface traffic
        const traffic = await mikrotik.getInterfaceTraffic(interfaceName);

        // 6. Handle MikroTik REST API array response
        const trafficData = Array.isArray(traffic)
            ? traffic[0]
            : traffic;

        if (!trafficData) {
            throw new Error("No traffic data returned from MikroTik");
        }

        // 7. Convert traffic values into numbers
        const rxBps = Number(
            trafficData["rx-bits-per-second"]
        ) || 0;

        const txBps = Number(
            trafficData["tx-bits-per-second"]
        ) || 0;

        const rxPackets = Number(
            trafficData["rx-packets-per-second"]
        ) || 0;

        const txPackets = Number(
            trafficData["tx-packets-per-second"]
        ) || 0;

        // 8. Return traffic information
        res.status(200).json({
            success: true,
            message: "Interface traffic retrieved successfully",
            data: {
                interface: interfaceName,
                type: selectedInterface.type,
                running: selectedInterface.running === "true",

                rxBps,
                txBps,

                rxMbps: Number(
                    (rxBps / 1000000).toFixed(3)
                ),

                txMbps: Number(
                    (txBps / 1000000).toFixed(3)
                ),

                rxPacketsPerSecond: rxPackets,
                txPacketsPerSecond: txPackets
            }
        });

    } catch (error) {
        console.error(
            "MikroTik traffic error:",
            error.message
        );

        res.status(503).json({
            success: false,
            message: "Unable to retrieve interface traffic"
        });
    }
}


// ==========================================
// EXPORT CONTROLLERS
// ==========================================
module.exports = {
    getStatus,
    getInterfaces,
    getTraffic
};
