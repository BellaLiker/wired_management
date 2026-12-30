
const fs = require("fs");
const path = require("path");
const { Agent, fetch } = require("undici");

const MIKROTIK_URL = process.env.MIKROTIK_URL;
const MIKROTIK_USER = process.env.MIKROTIK_USER;
const MIKROTIK_PASSWORD = process.env.MIKROTIK_PASSWORD;

const caPath = path.join(
    __dirname,
    "../../certs/mikrotik-ca.crt"
);

if (!MIKROTIK_URL || !MIKROTIK_USER || !MIKROTIK_PASSWORD) {
    throw new Error("MikroTik environment variables are missing");
}

const dispatcher = new Agent({
    connect: {
        ca: fs.readFileSync(caPath),
        rejectUnauthorized: true
    }
});

async function call(method, endpoint, body) {
    const url = new URL(`/rest${endpoint}`, MIKROTIK_URL);

    const response = await fetch(url, {
        method,
        dispatcher,
        headers: {
            Authorization:
                "Basic " +
                Buffer.from(
                    `${MIKROTIK_USER}:${MIKROTIK_PASSWORD}`
                ).toString("base64"),
            "Content-Type": "application/json"
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(8000)
    });

    const data = await response.text();

    if (!response.ok) {
        throw new Error(
            `MikroTik REST API ${response.status}: ${data}`
        );
    }

    return data ? JSON.parse(data) : null;
}

const getResource = () => call("GET", "/system/resource");
const getIdentity = () => call("GET", "/system/identity");
const getInterfaces = () => call("GET", "/interface");

// const getInterfaceTraffic = (interfaceName) =>
//     call("POST", "/interface/monitor-traffic", {
//         interface: interfaceName,
//         once: ""
//     });
const getInterfaceTraffic = async (interfaceName) => {
    const result = await call(
        "POST",
        "/interface/monitor-traffic",
        {
            interface: interfaceName,
            once: ""
        }
    );

    console.log("RAW MIKROTIK TRAFFIC:", result);

    return result;
};
module.exports = {
    call,
    getResource,
    getIdentity,
    getInterfaces,
    getInterfaceTraffic
};