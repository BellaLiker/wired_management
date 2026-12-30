
import { useEffect, useState } from "react";

import {
    Card,
    Table,
    Tag,
    Typography,
    Button,
    Space,
    Alert,
    Statistic,
    Row,
    Col
} from "antd";

import {
    ReloadOutlined,
    ApiOutlined
} from "@ant-design/icons";

import { getMikrotikInterfaces } from "../../services/mikrotikService";

const { Title, Text } = Typography;

function Interfaces() {
    const [interfaces, setInterfaces] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const loadInterfaces = async () => {
        setLoading(true);
        setError("");

        try {
            const result = await getMikrotikInterfaces();

            if (!result.success) {
                throw new Error(result.message || "Failed to load interfaces");
            }

            setInterfaces(result.data || []);
        } catch (err) {
            console.error("Interface API Error:", err);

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
            title: "Interface",
            dataIndex: "name",
            key: "name",
            render: (name) => (
                <Space>
                    <ApiOutlined style={{ color: "#1677ff" }} />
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
            render: (value) => value || "-"
        },
        {
            title: "MTU",
            dataIndex: "mtu",
            key: "mtu",
            render: (value) => value || "-"
        },
        {
            title: "Actual MTU",
            dataIndex: "actualMtu",
            key: "actualMtu",
            render: (value) => value || "-"
        },
        {
            title: "Running",
            dataIndex: "running",
            key: "running",
            render: (running) => (
                <Tag color={running ? "success" : "default"}>
                    {running ? "RUNNING" : "DOWN"}
                </Tag>
            )
        },
        {
            title: "Admin Status",
            dataIndex: "disabled",
            key: "disabled",
            render: (disabled) => (
                <Tag color={disabled ? "error" : "success"}>
                    {disabled ? "DISABLED" : "ENABLED"}
                </Tag>
            )
        }
    ];

    return (
        <div className="dashboard-container">

            <div className="dashboard-header">
                <div>
                    <Title level={2}>Network Interfaces</Title>
                    <Text type="secondary">
                        Real-time interface inventory from MikroTik.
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
                    message="Interface Loading Failed"
                    description={error}
                    style={{ marginBottom: 20 }}
                />
            )}

            <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
                <Col xs={24} sm={8}>
                    <Card>
                        <Statistic
                            title="Total Interfaces"
                            value={interfaces.length}
                        />
                    </Card>
                </Col>

                <Col xs={24} sm={8}>
                    <Card>
                        <Statistic
                            title="Running Interfaces"
                            value={runningCount}
                            valueStyle={{ color: "#389e0d" }}
                        />
                    </Card>
                </Col>

                <Col xs={24} sm={8}>
                    <Card>
                        <Statistic
                            title="Disabled Interfaces"
                            value={disabledCount}
                            valueStyle={{ color: "#cf1322" }}
                        />
                    </Card>
                </Col>
            </Row>

            <Card title="Interface Inventory">
                <Table
                    rowKey="id"
                    columns={columns}
                    dataSource={interfaces}
                    loading={loading}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true
                    }}
                    scroll={{ x: 1000 }}
                />
            </Card>

        </div>
    );
}

export default Interfaces;
