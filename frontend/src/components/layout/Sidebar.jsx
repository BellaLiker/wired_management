
import { Layout, Menu } from "antd";

import {
    DashboardOutlined,
    HddOutlined,
    ApiOutlined,
    LineChartOutlined,
    HomeOutlined,
    SettingOutlined
} from "@ant-design/icons";

import { useLocation, useNavigate } from "react-router-dom";

const { Sider } = Layout;

function Sidebar() {
    const navigate = useNavigate();
    const location = useLocation();

    const menuItems = [
        {
            key: "/",
            icon: <DashboardOutlined />,
            label: "Dashboard"
        },
        {
            key: "/devices",
            icon: <HddOutlined />,
            label: "Devices"
        },
        {
            key: "/interfaces",
            icon: <ApiOutlined />,
            label: "Interfaces"
        },
        {
            key: "/traffic",
            icon: <LineChartOutlined />,
            label: "Traffic Monitoring"
        },
        {
            key: "/rooms",
            icon: <HomeOutlined />,
            label: "Rooms"
        },
        {
            key: "/settings",
            icon: <SettingOutlined />,
            label: "Settings"
        }
    ];

    return (
        <Sider
            width={240}
            theme="light"
            className="app-sidebar"
        >
            <div className="sidebar-logo">
                <HddOutlined />
                <span>LAB-001</span>
            </div>

            <Menu
                mode="inline"
                selectedKeys={[location.pathname]}
                items={menuItems}
                onClick={({ key }) => navigate(key)}
                className="sidebar-menu"
            />
        </Sider>
    );
}

export default Sidebar;
