
require("dotenv").config();

const mikrotik = require("./src/services/mikrotikRestClient");

async function testConnection() {
    try {
        console.log("Connecting to MikroTik...");

        const identity = await mikrotik.getIdentity();
        const resource = await mikrotik.getResource();

        console.log("\nConnection successful!");
        console.log("Router Identity:", identity.name);
        console.log("Router Version:", resource.version);
        console.log("CPU Load:", resource["cpu-load"] + "%");
        console.log("Free Memory:", resource["free-memory"]);

    } catch (error) {
        console.error("\nConnection failed:");
        console.error(error.message);

        process.exitCode = 1;
    }
}

testConnection();
