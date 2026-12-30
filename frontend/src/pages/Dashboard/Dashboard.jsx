import { useCallback, useEffect, useRef, useState } from "react";
import {
    Alert, Button, ConfigProvider, Input, Progress, Segmented,
    Skeleton, Switch, Table, Tag, Tooltip, theme
} from "antd";
import {
    ApiOutlined, ArrowDownOutlined, ArrowUpOutlined, ClockCircleOutlined,
    DatabaseOutlined, HddOutlined, MoonOutlined, ReloadOutlined,
    SearchOutlined, StopOutlined, SunOutlined, ThunderboltOutlined
} from "@ant-design/icons";

import {
    getMikrotikStatus,
    getMikrotikInterfaces
} from "../../services/mikrotikService";
import "./Dashboard.css";

const REFRESH_MS = 10000;
const HISTORY_SIZE = 30;

// RouterOS often sends booleans as the strings "true" / "false"
const isTrue = (value) => value === true || value === "true";

const toMB = (bytes) =>
    Number.isFinite(Number(bytes)) ? `${(Number(bytes) / 1048576).toFixed(1)} MB` : "—";

const usedPercent = (free, total) =>
    Number(total) > 0 && Number.isFinite(Number(free))
        ? Math.round((1 - Number(free) / Number(total)) * 100)
        : null;

const loadColor = (value) =>
    value >= 85 ? "#ef4444" : value >= 60 ? "#f59e0b" : "#22c55e";

const stateOf = (item) =>
    isTrue(item.disabled) ? "disabled" : isTrue(item.running) ? "up" : "down";

const STATES = {
    up: { label: "Running", color: "success", icon: <ArrowUpOutlined /> },
    down: { label: "Not running", color: "error", icon: <ArrowDownOutlined /> },
    disabled: { label: "Disabled", color: "warning", icon: <StopOutlined /> }
};

function Sparkline({ values }) {
    if (values.length < 2) {
        return <div className="spark-empty">Collecting data…</div>;
    }

    const points = values
        .map((v, i) => `${(i / (values.length - 1)) * 100},${38 - (Math.min(v, 100) / 100) * 36}`)
        .join(" ");

    return (
        <svg className="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-label="CPU history">
            <polygon points={`0,40 ${points} 100,40`} />
            <polyline points={points} />
        </svg>
    );
}

function StatCard({ icon, label, value, hint, children }) {
    return (
        <section className="card stat-card">
            <div className="stat-head">
                <span className="stat-icon">{icon}</span>
                <span className="muted">{label}</span>
            </div>
            <div className="stat-value">{value}</div>
            {hint && <div className="muted small">{hint}</div>}
            {children}
        </section>
    );
}

function readTheme() {
    try {
        return localStorage.getItem("dashboard-theme") === "dark";
    } catch {
        return false;
    }
}

function Dashboard() {
    const [status, setStatus] = useState(null);
    const [interfaces, setInterfaces] = useState([]);
    const [cpuHistory, setCpuHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [updatedAt, setUpdatedAt] = useState(null);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [filter, setFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [dark, setDark] = useState(readTheme);
    const busy = useRef(false);

    const loadDashboard = useCallback(async () => {
        if (busy.current) return; // never stack requests on a slow router
        busy.current = true;
        setLoading(true);

        try {
            const [statusResult, interfaceResult] = await Promise.all([
                getMikrotikStatus(),
                getMikrotikInterfaces()
            ]);

            if (!statusResult.success || !interfaceResult.success) {
                throw new Error("Backend returned an unsuccessful response");
            }

            setStatus(statusResult.data);
            setInterfaces(interfaceResult.data || []);
            setCpuHistory((old) =>
                [...old, Number(statusResult.data.cpuLoad) || 0].slice(-HISTORY_SIZE)
            );
            setUpdatedAt(new Date());
            setError("");
        } catch (err) {
            console.error("Dashboard API Error:", err);
            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to connect to backend"
            );
        } finally {
            busy.current = false;
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    useEffect(() => {
        if (!autoRefresh) return undefined;

        const timer = setInterval(() => {
            if (!document.hidden) loadDashboard();
        }, REFRESH_MS);

        return () => clearInterval(timer);
    }, [autoRefresh, loadDashboard]);

    const toggleTheme = () => {
        setDark(!dark);
        try {
            localStorage.setItem("dashboard-theme", dark ? "light" : "dark");
        } catch {
            // storage blocked: the theme just isn't remembered
        }
    };

    const counts = { all: interfaces.length, up: 0, down: 0, disabled: 0 };
    interfaces.forEach((item) => { counts[stateOf(item)] += 1; });

    const rows = interfaces.filter(
        (item) =>
            (filter === "all" || stateOf(item) === filter) &&
            `${item.name} ${item.type}`.toLowerCase().includes(search.trim().toLowerCase())
    );

    const columns = [
        {
            title: "Interface",
            dataIndex: "name",
            sorter: (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }),
            render: (name, item) => (
                <div className="iface">
                    <span className={`dot ${stateOf(item)}`} />
                    <div>
                        <strong>{name}</strong>
                        <div className="iface-type muted small">{item.type}</div>
                    </div>
                </div>
            )
        },
        { title: "Type", dataIndex: "type", responsive: ["sm"] },
        {
            title: "Status",
            align: "right",
            render: (_, item) => {
                const s = STATES[stateOf(item)];
                return <Tag color={s.color} icon={s.icon}>{s.label}</Tag>;
            }
        }
    ];

    const cpu = Number(status?.cpuLoad) || 0;
    const memory = status ? usedPercent(status.freeMemory, status.totalMemory) : null;
    const storage = status ? usedPercent(status.freeHddSpace, status.totalHddSpace) : null;
    const connection = error ? "offline" : status ? "online" : "connecting";

    return (
        <ConfigProvider
            theme={{
                algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
                token: { colorPrimary: "#6366f1", borderRadius: 10 }
            }}
        >
            <main className="dashboard" data-theme={dark ? "dark" : "light"}>
                <header className="topbar">
                    <div>
                        <h1>LAB-001 Network Dashboard</h1>
                        <div className="topbar-sub">
                            <span className={`pill ${connection}`}>
                                <span className="pulse" />
                                {connection.toUpperCase()}
                            </span>
                            <span className="muted">
                                {updatedAt
                                    ? `Last updated ${updatedAt.toLocaleTimeString()}`
                                    : "Waiting for router…"}
                            </span>
                        </div>
                    </div>

                    <div className="actions">
                        <label className="auto muted">
                            <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} />
                            Auto refresh
                        </label>
                        <Tooltip title={dark ? "Light mode" : "Dark mode"}>
                            <Button
                                aria-label="Toggle theme"
                                icon={dark ? <SunOutlined /> : <MoonOutlined />}
                                onClick={toggleTheme}
                            />
                        </Tooltip>
                        <Button type="primary" icon={<ReloadOutlined />} onClick={loadDashboard} loading={loading}>
                            Refresh
                        </Button>
                    </div>
                </header>

                {error && (
                    <Alert
                        className="alert"
                        type="error"
                        showIcon
                        message="Connection Error"
                        description={status ? `${error}. Showing the last data received.` : error}
                    />
                )}

                {!status && loading && (
                    <section className="card"><Skeleton active paragraph={{ rows: 8 }} /></section>
                )}

                {status && (
                    <div className={error ? "stale" : ""}>
                        <div className="stats">
                            <StatCard
                                icon={<ThunderboltOutlined />}
                                label="CPU load"
                                value={<span style={{ color: loadColor(cpu) }}>{cpu}%</span>}
                            >
                                <Sparkline values={cpuHistory} />
                            </StatCard>

                            <StatCard
                                icon={<DatabaseOutlined />}
                                label="Memory used"
                                value={memory === null ? "—" : `${memory}%`}
                                hint={`${toMB(status.freeMemory)} free of ${toMB(status.totalMemory)}`}
                            >
                                <Progress percent={memory ?? 0} showInfo={false} strokeColor={loadColor(memory)} />
                            </StatCard>

                            <StatCard
                                icon={<HddOutlined />}
                                label={storage === null ? "Free storage" : "Storage used"}
                                value={storage === null ? toMB(status.freeHddSpace) : `${storage}%`}
                                hint={storage === null ? null : `${toMB(status.freeHddSpace)} free`}
                            >
                                {storage !== null && (
                                    <Progress percent={storage} showInfo={false} strokeColor={loadColor(storage)} />
                                )}
                            </StatCard>

                            <StatCard
                                icon={<ApiOutlined />}
                                label="Interfaces running"
                                value={`${counts.up} / ${counts.all}`}
                                hint={`${counts.down} not running · ${counts.disabled} disabled`}
                            >
                                <Progress
                                    percent={counts.all ? (counts.up / counts.all) * 100 : 0}
                                    showInfo={false}
                                    strokeColor="#22c55e"
                                />
                            </StatCard>
                        </div>

                        <div className="content">
                            <section className="card">
                                <div className="card-head">
                                    <h2>Network interfaces</h2>
                                    <Input
                                        className="search"
                                        allowClear
                                        prefix={<SearchOutlined />}
                                        placeholder="Search name or type"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                    />
                                </div>
                                <Segmented
                                    className="filters"
                                    value={filter}
                                    onChange={setFilter}
                                    options={[
                                        { value: "all", label: `All ${counts.all}` },
                                        { value: "up", label: `Running ${counts.up}` },
                                        { value: "down", label: `Down ${counts.down}` },
                                        { value: "disabled", label: `Disabled ${counts.disabled}` }
                                    ]}
                                />
                                <Table
                                    columns={columns}
                                    dataSource={rows}
                                    rowKey={(item) => item.id ?? item[".id"] ?? item.name}
                                    pagination={{ pageSize: 8, hideOnSinglePage: true }}
                                    locale={{ emptyText: "No interfaces found" }}
                                />
                            </section>

                            <aside className="card">
                                <h2>Router information</h2>
                                <dl className="info">
                                    <div><dt>Identity</dt><dd>{status.identity}</dd></div>
                                    <div><dt>RouterOS</dt><dd>{status.version}</dd></div>
                                    <div><dt><ClockCircleOutlined /> Uptime</dt><dd>{status.uptime}</dd></div>
                                    <div><dt>Total memory</dt><dd>{toMB(status.totalMemory)}</dd></div>
                                    <div><dt>Free memory</dt><dd>{toMB(status.freeMemory)}</dd></div>
                                    <div><dt>Free storage</dt><dd>{toMB(status.freeHddSpace)}</dd></div>
                                </dl>
                            </aside>
                        </div>
                    </div>
                )}
            </main>
        </ConfigProvider>
    );
}

export default Dashboard;