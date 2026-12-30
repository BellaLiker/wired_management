
import { useEffect, useState } from "react";

import {
    Card,
    Table,
    Tag,
    Typography,
    Button,
    Space,
    Alert,
    Spin
} from "antd";

import {
    ReloadOutlined,
    HddOutlined
} from "@ant-design/icons";

import { getMikrotikInterfaces } from "../../services/mikrotikService";

const { Title, Text } = Typography;

function Devices() {
    const [interfaces, setInterfaces] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadInterfaces = async () => {
        setLoading(true);
        setError("");

        try {
            const result = await getMikrotikInterfaces();

            if (!result.success) {
                throw new Error(result.message || "Unable to retrieve interfaces");
            }

            setInterfaces(result.data || []);
        } catch (err) {
            console.error("Devices API Error:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to connect to MikroTik"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadInterfaces();
    }, []);

    const runningCount = interfaces.filter(
        (item) => item.running
    ).length;

    const disabledCount = interfaces.filter(
        (item) => item.disabled
    ).length;

    const columns = [
        {
            title: "Interface Name",
            dataIndex: "name",
            key: "name",
            render: (name) => (
                <Space>
                    <HddOutlined style={{ color: "#1677ff" }} />
                    <Text strong>{name}</Text>
                </Space>
            )
        },
        {
            title: "Type",
            dataIndex: "type",
            key: "type"
        },
        {
            title: "MAC Address",
            dataIndex: "macAddress",
            key: "macAddress",
            render: (mac) => mac || "-"
        },
        {
            title: "MTU",
            dataIndex: "mtu",
            key: "mtu",
            render: (mtu) => mtu || "-"
        },
        {
            title: "Status",
            key: "status",
            render: (_, record) => (
                <Tag color={record.running ? "success" : "default"}>
                    {record.running ? "RUNNING" : "NOT RUNNING"}
                </Tag>
            )
        },
        {
            title: "Enabled",
            key: "enabled",
            render: (_, record) => (
                <Tag color={record.disabled ? "error" : "success"}>
                    {record.disabled ? "DISABLED" : "ENABLED"}
                </Tag>
            )
        }
    ];

    return (
        <div>
            <div className="dashboard-header">
                <div>
                    <Title level={2}>Network Devices</Title>
                    <Text type="secondary">
                        Monitor MikroTik interfaces and device status.
                    </Text>
                </div>

                <Button
                    icon={<ReloadOutlined />}
                    onClick={loadInterfaces}
                    loading={loading}
                >
                    Refresh
                </Button>
            </div>

            {error && (
                <Alert
                    type="error"
                    showIcon
                    message="Unable to Load Devices"
                    description={error}
                    style={{ marginBottom: 20 }}
                />
            )}

            <Space
                size="middle"
                wrap
                style={{ marginBottom: 20 }}
            >
                <Card>
                    <Text type="secondary">Total Interfaces</Text>
                    <Title level={2}>{interfaces.length}</Title>
                </Card>

                <Card>
                    <Text type="secondary">Running</Text>
                    <Title level={2} style={{ color: "#389e0d" }}>
                        {runningCount}
                    </Title>
                </Card>

                <Card>
                    <Text type="secondary">Disabled</Text>
                    <Title level={2} style={{ color: "#cf1322" }}>
                        {disabledCount}
                    </Title>
                </Card>
            </Space>

            <Card title="MikroTik Interface Inventory">
                {loading && interfaces.length === 0 ? (
                    <Spin size="large" />
                ) : (
                    <Table
                        rowKey="id"
                        columns={columns}
                        dataSource={interfaces}
                        loading={loading}
                        pagination={{
                            pageSize: 10,
                            showSizeChanger: true
                        }}
                        scroll={{ x: 800 }}
                    />
                )}
            </Card>
        </div>
    );
}

export default Devices;
