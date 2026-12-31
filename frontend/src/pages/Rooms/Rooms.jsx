import { useCallback, useEffect, useState } from "react";
import {
    Alert, Button, ConfigProvider, Drawer, Dropdown, Empty, Form, Input, InputNumber,
    Modal, Progress, Segmented, Skeleton, Table, Tag, Timeline, Typography, message
} from "antd";
import {
    AppstoreOutlined, BarsOutlined, DeleteOutlined, EditOutlined, HistoryOutlined,
    MoreOutlined, PlusOutlined, PoweroffOutlined, ReloadOutlined, SearchOutlined,
    ThunderboltOutlined
} from "@ant-design/icons";

import api from "../../services/api";
import "./Rooms.css";

const { Title, Text } = Typography;

const DAY = 86400000;
const errorText = (err) => err.response?.data?.message || err.message;
const speedText = (item) =>
    item.download_mbps == null ? "-" : `${Number(item.download_mbps)}/${Number(item.upload_mbps)} Mbps`;
const dateText = (value) => (value ? new Date(value).toLocaleString() : "Never");

// Everything the screen needs to know about one room's state
function describe(room, now) {
    const end = room.expires_at ? new Date(room.expires_at).getTime() : null;
    const left = end === null ? null : Math.max(0, end - now);
    const paid = Boolean(room.package_id) && !room.is_default;
    const soon = paid && left !== null && left <= 3 * DAY;

    let percent = 0;
    if (left !== null) {
        const total = end - new Date(room.start_date).getTime();
        percent = total > 0 ? Math.round((left / total) * 100) : 0;
    }

    let remaining = "No expiry";
    if (left !== null) {
        if (left >= DAY) remaining = `${Math.ceil(left / DAY)} days left`;
        else if (left >= 3600000) remaining = `${Math.ceil(left / 3600000)} hours left`;
        else remaining = left > 0 ? `${Math.ceil(left / 60000)} minutes left` : "Expiring now";
    }

    const tone = room.room_status !== "active" ? "inactive" : soon ? "soon" : paid ? "paid" : "default";
    const label = { inactive: "Inactive", soon: "Expiring soon", paid: "Paid", default: "Default" }[tone];
    const color = { inactive: "error", soon: "warning", paid: "processing", default: "default" }[tone];

    return { left, paid, soon, percent, remaining, tone, label, color };
}

// ---------- Add / edit room ----------

function RoomDrawer({ room, rooms, onClose, onSaved, toast }) {
    const [form] = Form.useForm();
    const [saving, setSaving] = useState(false);
    const editing = Boolean(room?.id);

    // Suggest the next free VLAN, subnet and gateway for a new room
    const nextVlan = Math.max(100, ...rooms.map((r) => Number(r.vlan_id) || 0)) + 1;
    const initial = editing
        ? room
        : nextVlan <= 254
            ? { vlan_id: nextVlan, subnet: `192.168.${nextVlan}.0/24`, gateway_ip: `192.168.${nextVlan}.1` }
            : {};

    const save = async (values) => {
        setSaving(true);
        try {
            const { data } = editing
                ? await api.put(`/rooms/${room.id}`, { ...values, description: values.description || "" })
                : await api.post("/rooms", values);
            onSaved(data, editing ? "Room updated" : "Room added");
        } catch (err) {
            toast.error(errorText(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Drawer
            open
            title={editing ? `Edit ${room.room_number}` : "Add room"}
            onClose={onClose}
            size={420}
            extra={<Button type="primary" loading={saving} onClick={() => form.submit()}>Save</Button>}
        >
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 20 }}
                title="The VLAN, DHCP and switch port must also be set up on your MikroTik devices."
            />
            <Form form={form} layout="vertical" initialValues={initial} onFinish={save}>
                <Form.Item name="room_number" label="Room number" rules={[{ required: true, whitespace: true }]}>
                    <Input placeholder="ROOM-06" maxLength={50} autoFocus />
                </Form.Item>
                <Form.Item name="description" label="Description">
                    <Input placeholder="Optional" maxLength={255} />
                </Form.Item>
                <Form.Item name="vlan_id" label="VLAN ID" rules={[{ required: true }]}>
                    <InputNumber min={1} max={4094} precision={0} style={{ width: "100%" }} />
                </Form.Item>
                <Form.Item name="subnet" label="Subnet" rules={[{ required: true }]}>
                    <Input placeholder="192.168.106.0/24" />
                </Form.Item>
                <Form.Item name="gateway_ip" label="Gateway" rules={[{ required: true }]}>
                    <Input placeholder="192.168.106.1" />
                </Form.Item>
            </Form>
        </Drawer>
    );
}

// ---------- Change package ----------

function PackageModal({ room, now, packages, onClose, onSaved, toast }) {
    const [picked, setPicked] = useState(null);
    const [saving, setSaving] = useState(false);
    const info = describe(room, now);

    const assign = async () => {
        setSaving(true);
        try {
            const { data } = await api.post("/subscriptions/assign", {
                room_id: room.id,
                package_id: picked
            });
            onSaved(data, `${room.room_number} package changed`);
        } catch (err) {
            toast.error(errorText(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            title={`Change package: ${room.room_number}`}
            okText="Apply package"
            onOk={assign}
            onCancel={onClose}
            okButtonProps={{ disabled: !picked }}
            confirmLoading={saving}
        >
            <p className="room-meta" style={{ marginBottom: 12 }}>
                Current: {room.package_name || "none"} ({speedText(room)})
            </p>

            {packages.map((item) => (
                <button
                    type="button"
                    key={item.id}
                    className={`plan ${picked === item.id ? "on" : ""}`}
                    aria-pressed={picked === item.id}
                    onClick={() => setPicked(item.id)}
                >
                    <div>
                        <strong>{item.package_name}</strong>
                        <br />
                        <span>{item.is_default ? "Never expires" : `${item.duration_days} days`}</span>
                    </div>
                    <div>
                        <strong>{speedText(item)}</strong>
                        <br />
                        <span>{Number(item.price) ? `$${Number(item.price).toFixed(2)}` : "Free"}</span>
                    </div>
                </button>
            ))}

            {picked && info.paid && info.left > 0 && (
                <Alert
                    type="warning"
                    showIcon
                    title={`The current package still has time (${info.remaining}). It will be replaced and that time is lost.`}
                />
            )}
        </Modal>
    );
}

// ---------- History ----------

function HistoryDrawer({ room, onClose }) {
    const [items, setItems] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        api.get(`/subscriptions/room/${room.id}`)
            .then(({ data }) => setItems(data.data))
            .catch((err) => setError(errorText(err)));
    }, [room.id]);

    return (
        <Drawer open title={`History: ${room.room_number}`} onClose={onClose} size={420}>
            {error && <Alert type="error" showIcon title={error} />}
            {!error && !items && <Skeleton active />}
            {items && !items.length && <Empty description="No history yet" />}
            {items && items.length > 0 && (
                <Timeline
                    items={items.map((item) => ({
                        color: item.status === "active" ? "green" : "gray",
                        content: (
                            <>
                                <Text strong>{item.package_name}</Text> <Tag>{item.status}</Tag>
                                <div className="room-meta">{speedText(item)}</div>
                                <div className="room-meta">Start: {dateText(item.start_date)}</div>
                                <div className="room-meta">Expiry: {dateText(item.expires_at)}</div>
                            </>
                        )
                    }))}
                />
            )}
        </Drawer>
    );
}

// ---------- Page ----------

function Rooms() {
    const [rooms, setRooms] = useState([]);
    const [packages, setPackages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [now, setNow] = useState(Date.now);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [view, setView] = useState("grid");
    const [dialog, setDialog] = useState(null); // { type, room }
    const [toast, toastHolder] = message.useMessage();
    const [modal, modalHolder] = Modal.useModal();

    const load = useCallback(async () => {
        try {
            const [roomRes, packageRes] = await Promise.all([
                api.get("/rooms"),
                api.get("/packages")
            ]);
            setRooms(roomRes.data.data);
            setPackages(packageRes.data.data.filter((p) => p.status === "active"));
            setNow(Date.now());
            setError("");
        } catch (err) {
            setError(errorText(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const first = setTimeout(load, 0);
        const timer = setInterval(load, 15000); // shows automatic expiry
        return () => {
            clearTimeout(first);
            clearInterval(timer);
        };
    }, [load]);

    const close = () => setDialog(null);

    const saved = (result, text) => {
        if (result.routerSynced === false) {
            toast.warning(`${text}, but the router is not updated yet. It will retry.`);
        } else {
            toast.success(text);
        }
        close();
        load();
    };

    const run = async (request, text) => {
        try {
            const { data } = await request();
            saved(data, text);
        } catch (err) {
            toast.error(errorText(err));
        }
    };

    const confirmStatus = (room) => {
        const active = room.room_status === "active";
        modal.confirm({
            title: `${active ? "Deactivate" : "Activate"} ${room.room_number}?`,
            content: active
                ? "Speed drops to the default package speed and packages cannot be changed."
                : "The room gets the speed of its current package again.",
            okText: active ? "Deactivate" : "Activate",
            okButtonProps: { danger: active },
            onOk: () => run(
                () => api.patch(`/rooms/${room.id}/status`, { status: active ? "inactive" : "active" }),
                active ? "Room deactivated" : "Room activated"
            )
        });
    };

    const confirmDelete = (room) => {
        modal.confirm({
            title: `Delete ${room.room_number}?`,
            content: "This cannot be undone. Rooms that had a paid package cannot be deleted.",
            okText: "Delete",
            okButtonProps: { danger: true },
            onOk: () => run(() => api.delete(`/rooms/${room.id}`), "Room deleted")
        });
    };

    const actions = (room) => {
        const active = room.room_status === "active";
        return (
            <div className="room-actions">
                <Button
                    className="grow"
                    type="primary"
                    icon={<ThunderboltOutlined />}
                    disabled={!active}
                    onClick={() => setDialog({ type: "package", room })}
                >
                    Package
                </Button>
                <Button
                    icon={<HistoryOutlined />}
                    aria-label={`History of ${room.room_number}`}
                    onClick={() => setDialog({ type: "history", room })}
                />
                <Dropdown
                    trigger={["click"]}
                    menu={{
                        items: [
                            { key: "edit", icon: <EditOutlined />, label: "Edit room" },
                            { key: "status", icon: <PoweroffOutlined />, label: active ? "Deactivate" : "Activate" },
                            { key: "delete", icon: <DeleteOutlined />, label: "Delete", danger: true }
                        ],
                        onClick: ({ key }) => {
                            if (key === "edit") setDialog({ type: "room", room });
                            if (key === "status") confirmStatus(room);
                            if (key === "delete") confirmDelete(room);
                        }
                    }}
                >
                    <Button icon={<MoreOutlined />} aria-label={`More actions for ${room.room_number}`} />
                </Dropdown>
            </div>
        );
    };

    const list = rooms.map((room) => ({ ...room, info: describe(room, now) }));
    const filters = {
        all: () => true,
        paid: (r) => r.info.paid,
        soon: (r) => r.info.soon,
        inactive: (r) => r.room_status !== "active"
    };
    const stats = [
        ["all", "All rooms"],
        ["paid", "Paid packages"],
        ["soon", "Expire in 3 days"],
        ["inactive", "Inactive"]
    ];
    const needle = search.trim().toLowerCase();
    const shown = list.filter(
        (r) =>
            filters[filter](r) &&
            `${r.room_number} ${r.description || ""} ${r.subnet} ${r.vlan_id} ${r.package_name || ""}`
                .toLowerCase()
                .includes(needle)
    );

    const columns = [
        {
            title: "Room",
            dataIndex: "room_number",
            sorter: (a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true })
        },
        { title: "VLAN", dataIndex: "vlan_id" },
        { title: "Subnet", dataIndex: "subnet" },
        { title: "Package", render: (_, r) => `${r.package_name || "-"} (${speedText(r)})` },
        { title: "Status", render: (_, r) => <Tag color={r.info.color}>{r.info.label}</Tag> },
        {
            title: "Expires",
            sorter: (a, b) => (a.info.left ?? Infinity) - (b.info.left ?? Infinity),
            render: (_, r) => (r.expires_at ? `${r.info.remaining} (${dateText(r.expires_at)})` : "Never")
        },
        { title: "Actions", width: 220, render: (_, r) => actions(r) }
    ];

    return (
        <ConfigProvider theme={{ token: { colorPrimary: "#4f46e5", borderRadius: 10 } }}>
            {toastHolder}
            {modalHolder}

            <div className="rooms">
                <header className="rooms-head">
                    <div>
                        <Title level={2}>Rooms</Title>
                        <Text type="secondary">Manage room internet packages and speeds.</Text>
                    </div>
                    <div className="rooms-toolbar" style={{ marginBottom: 0 }}>
                        <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setDialog({ type: "room" })}>
                            Add room
                        </Button>
                    </div>
                </header>

                {error && (
                    <Alert
                        type="error"
                        showIcon
                        style={{ marginBottom: 16 }}
                        title="Cannot load rooms"
                        description={error}
                    />
                )}

                <div className="rooms-stats">
                    {stats.map(([key, label]) => (
                        <button
                            type="button"
                            key={key}
                            className={`rooms-stat ${filter === key ? "on" : ""}`}
                            aria-pressed={filter === key}
                            onClick={() => setFilter(key)}
                        >
                            <span>{label}</span>
                            <strong>{list.filter(filters[key]).length}</strong>
                        </button>
                    ))}
                </div>

                <div className="rooms-toolbar">
                    <Input
                        className="rooms-search"
                        allowClear
                        prefix={<SearchOutlined />}
                        placeholder="Search room, VLAN, subnet or package"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <Segmented
                        value={view}
                        onChange={setView}
                        options={[
                            { value: "grid", label: "Cards", icon: <AppstoreOutlined /> },
                            { value: "table", label: "Table", icon: <BarsOutlined /> }
                        ]}
                    />
                </div>

                {loading ? (
                    <Skeleton active paragraph={{ rows: 8 }} />
                ) : !shown.length ? (
                    <Empty description={rooms.length ? "No rooms match your search" : "No rooms yet"} />
                ) : view === "table" ? (
                    <Table rowKey="id" columns={columns} dataSource={shown} scroll={{ x: 1100 }} />
                ) : (
                    <div className="rooms-grid">
                        {shown.map((room) => (
                            <article key={room.id} className={`room-card ${room.info.tone}`}>
                                <div className="room-top">
                                    <span className="room-name">{room.room_number}</span>
                                    <Tag color={room.info.color}>{room.info.label}</Tag>
                                </div>
                                <div>
                                    <div className="room-speed">
                                        {room.download_mbps == null ? "-" : Number(room.download_mbps)}
                                        <small> Mbps down · {room.upload_mbps == null ? "-" : Number(room.upload_mbps)} up</small>
                                    </div>
                                    <Text strong>{room.package_name || "No package"}</Text>
                                </div>
                                <div className="room-meta">VLAN {room.vlan_id} · {room.subnet}</div>
                                <div className="room-expiry">
                                    <div className="room-meta" title={dateText(room.expires_at)}>{room.info.remaining}</div>
                                    {room.expires_at && (
                                        <Progress
                                            percent={room.info.percent}
                                            showInfo={false}
                                            size="small"
                                            strokeColor={room.info.soon ? "#f59e0b" : "#4f46e5"}
                                        />
                                    )}
                                </div>
                                {actions(room)}
                            </article>
                        ))}
                    </div>
                )}
            </div>

            {dialog?.type === "room" && (
                <RoomDrawer room={dialog.room} rooms={rooms} toast={toast} onClose={close} onSaved={saved} />
            )}
            {dialog?.type === "package" && (
                <PackageModal room={dialog.room} now={now} packages={packages} toast={toast} onClose={close} onSaved={saved} />
            )}
            {dialog?.type === "history" && <HistoryDrawer room={dialog.room} onClose={close} />}
        </ConfigProvider>
    );
}

export default Rooms;
