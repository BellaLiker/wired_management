import { useCallback, useEffect, useState } from "react";
import { Alert, Button, ConfigProvider, Empty, Segmented, Select, Skeleton, Tag } from "antd";
import {
    ArrowDownOutlined, ArrowUpOutlined, DownloadOutlined,
    PauseOutlined, CaretRightOutlined, ReloadOutlined
} from "@ant-design/icons";
import {
    ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip
} from "recharts";

import {
    getMikrotikInterfaces,
    getMikrotikTraffic
} from "../../services/mikrotikService";
import "./Traffic.css";

const POLL_MS = 2000;
const MAX_HISTORY = 150;
const RX_COLOR = "#6366f1";
const TX_COLOR = "#0d9488";

// RouterOS often sends booleans as the strings "true" / "false"
const isTrue = (value) => value === true || value === "true";

const errorText = (err, fallback) =>
    err.response?.data?.message || err.message || fallback;

function formatSpeed(value) {
    const speed = Number(value) || 0;
    if (speed >= 1e9) return `${(speed / 1e9).toFixed(2)} Gbps`;
    if (speed >= 1e6) return `${(speed / 1e6).toFixed(2)} Mbps`;
    if (speed >= 1e3) return `${(speed / 1e3).toFixed(1)} Kbps`;
    return `${speed.toFixed(0)} bps`;
}

// ---------- Data hooks ----------

function useInterfaces() {
    const [interfaces, setInterfaces] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const result = await getMikrotikInterfaces();
            if (!result.success) throw new Error(result.message || "Unable to load interfaces");

            setInterfaces(
                (result.data || []).filter(
                    (item) => isTrue(item.running) && !isTrue(item.disabled)
                )
            );
            setError("");
        } catch (err) {
            setError(errorText(err, "Unable to load interfaces"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

    return { interfaces, loading, error, reload };
}

function useTraffic(name, paused, refreshKey) {
    const [state, setState] = useState({ name: "", history: [], latest: null, error: "" });

    useEffect(() => {
        if (!name || paused) return undefined;

        let active = true;
        let timer;

        async function poll() {
            if (!document.hidden) {
                try {
                    const result = await getMikrotikTraffic(name);
                    if (!result.success) throw new Error(result.message || "Unable to retrieve traffic");
                    if (!active) return;

                    const data = result.data;
                    const at = new Date();
                    const reading = {
                        time: at.toLocaleTimeString(),
                        rx: Number(data.rxBps) || 0,
                        tx: Number(data.txBps) || 0
                    };

                    setState((old) => ({
                        name,
                        latest: { ...data, at },
                        history: [...(old.name === name ? old.history : []), reading].slice(-MAX_HISTORY),
                        error: ""
                    }));
                } catch (err) {
                    if (!active) return;
                    const error = errorText(err, "Unable to retrieve interface traffic");
                    setState((old) =>
                        old.name === name
                            ? { ...old, error }
                            : { name, history: [], latest: null, error }
                    );
                }
            }
            // schedule the next read only after this one has finished
            if (active) timer = setTimeout(poll, POLL_MS);
        }

        poll();

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [name, paused, refreshKey]);

    // never show the previous interface's numbers
    return state.name === name ? state : { history: [], latest: null, error: "" };
}

// ---------- UI ----------

function SpeedCard({ kind, label, icon, value, packets, values }) {
    const peak = values.length ? Math.max(...values) : 0;
    const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

    return (
        <section className={`t-card speed ${kind}`}>
            <div className="speed-head">
                <span className="speed-icon">{icon}</span>
                <span>{label}</span>
            </div>
            <div className="speed-value">{formatSpeed(value)}</div>
            <dl>
                <div><dt>Average</dt><dd>{formatSpeed(average)}</dd></div>
                <div><dt>Peak</dt><dd>{formatSpeed(peak)}</dd></div>
                <div><dt>Packets/s</dt><dd>{(Number(packets) || 0).toLocaleString()}</dd></div>
            </dl>
        </section>
    );
}

function exportCsv(name, history) {
    const lines = ["time,rx_bps,tx_bps", ...history.map((r) => `${r.time},${r.rx},${r.tx}`)];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `traffic-${name}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

function Traffic() {
    const { interfaces, loading, error: listError, reload } = useInterfaces();
    const [picked, setPicked] = useState("");
    const [paused, setPaused] = useState(false);
    const [points, setPoints] = useState(30);
    const [refreshKey, setRefreshKey] = useState(0);

    // use the chosen interface, otherwise the first running one
    const selected = picked || interfaces[0]?.name || "";
    const info = interfaces.find((item) => item.name === selected);
    const { history, latest, error } = useTraffic(selected, paused, refreshKey);

    const visible = history.slice(-points);
    const message = listError || error;
    const status = message ? "error" : paused ? "paused" : latest ? "live" : "waiting";
    const statusLabel = { error: "Connection problem", paused: "Paused", live: "Live", waiting: "Connecting" }[status];

    const refresh = () => {
        reload();
        setRefreshKey((key) => key + 1);
    };

    return (
        <ConfigProvider theme={{ token: { colorPrimary: RX_COLOR, borderRadius: 10 } }}>
            <div className="traffic">
                <header className="t-header">
                    <div>
                        <h1>Traffic Monitoring</h1>
                        <div className="t-sub">
                            <span className={`t-pill ${status}`}><i />{statusLabel}</span>
                            <span>
                                {latest ? `Last updated ${latest.at.toLocaleTimeString()}` : "Waiting for traffic data…"}
                            </span>
                        </div>
                    </div>

                    <div className="t-actions">
                        <Select
                            className="t-select"
                            showSearch
                            aria-label="Network interface"
                            placeholder="Select interface"
                            loading={loading}
                            value={selected || undefined}
                            onChange={setPicked}
                            optionFilterProp="label"
                            options={interfaces.map((item) => ({
                                value: item.name,
                                label: `${item.name} (${item.type})`
                            }))}
                        />
                        <Button
                            icon={paused ? <CaretRightOutlined /> : <PauseOutlined />}
                            onClick={() => setPaused((value) => !value)}
                        >
                            {paused ? "Resume" : "Pause"}
                        </Button>
                        <Button type="primary" icon={<ReloadOutlined />} onClick={refresh} loading={loading}>
                            Refresh
                        </Button>
                    </div>
                </header>

                {message && (
                    <Alert
                        className="t-alert"
                        type="error"
                        showIcon
                        message="Traffic Monitoring Error"
                        description={latest ? `${message}. Showing the last data received.` : message}
                    />
                )}

                {loading && !interfaces.length ? (
                    <section className="t-card"><Skeleton active paragraph={{ rows: 8 }} /></section>
                ) : !selected ? (
                    <section className="t-card">
                        <Empty description={listError ? "Could not load interfaces" : "No running interfaces found"} />
                    </section>
                ) : (
                    <>
                        <div className="t-speeds">
                            <SpeedCard
                                kind="rx" label="Download (RX)" icon={<ArrowDownOutlined />}
                                value={latest?.rxBps} packets={latest?.rxPacketsPerSecond}
                                values={visible.map((r) => r.rx)}
                            />
                            <SpeedCard
                                kind="tx" label="Upload (TX)" icon={<ArrowUpOutlined />}
                                value={latest?.txBps} packets={latest?.txPacketsPerSecond}
                                values={visible.map((r) => r.tx)}
                            />
                        </div>

                        <section className="t-card">
                            <div className="chart-head">
                                <div>
                                    <h2>Live bandwidth</h2>
                                    <div className="t-legend">
                                        <span className="rx">Download</span>
                                        <span className="tx">Upload</span>
                                        <Tag>{selected}</Tag>
                                        <Tag>{latest?.type || info?.type || "-"}</Tag>
                                    </div>
                                </div>
                                <div className="t-actions">
                                    <Segmented
                                        value={points}
                                        onChange={setPoints}
                                        options={[
                                            { value: 30, label: "30" },
                                            { value: 60, label: "60" },
                                            { value: 150, label: "150" }
                                        ]}
                                    />
                                    <Button
                                        icon={<DownloadOutlined />}
                                        disabled={!history.length}
                                        onClick={() => exportCsv(selected, history)}
                                    >
                                        CSV
                                    </Button>
                                </div>
                            </div>

                            {!visible.length ? (
                                <Skeleton active paragraph={{ rows: 6 }} title={false} />
                            ) : (
                                <div className="t-chart">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={visible} margin={{ top: 10, right: 32, left: 0, bottom: 0 }}>
                                            <CartesianGrid stroke="#eef0f5" vertical={false} />
                                            <XAxis dataKey="time" tick={{ fontSize: 11 }} minTickGap={40} tickLine={false} />
                                            <YAxis
                                                width={78}
                                                tick={{ fontSize: 11 }}
                                                tickFormatter={formatSpeed}
                                                axisLine={false}
                                                tickLine={false}
                                            />
                                            <Tooltip formatter={(value) => formatSpeed(value)} />
                                            <Area
                                                type="monotone" dataKey="rx" name="Download"
                                                stroke={RX_COLOR} fill={RX_COLOR} fillOpacity={0.12}
                                                strokeWidth={2} isAnimationActive={false}
                                            />
                                            <Area
                                                type="monotone" dataKey="tx" name="Upload"
                                                stroke={TX_COLOR} fill={TX_COLOR} fillOpacity={0.12}
                                                strokeWidth={2} isAnimationActive={false}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                            <p className="t-note">
                                Updates every {POLL_MS / 1000} seconds. Average and peak cover the readings shown.
                            </p>
                        </section>
                    </>
                )}
            </div>
        </ConfigProvider>
    );
}

export default Traffic;