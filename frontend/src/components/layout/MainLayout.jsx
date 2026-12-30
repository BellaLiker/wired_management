
import { Layout, Typography, Tag } from "antd";
import { WifiOutlined } from "@ant-design/icons";

import Sidebar from "./Sidebar";

const { Header, Content } = Layout;
const { Text } = Typography;

function MainLayout({ children }) {
    return (
        <Layout className="main-layout">
            <Sidebar />

            <Layout>
                <Header className="app-header">
                    <Text strong>Network Management System</Text>

                    <Tag color="success">
                        <WifiOutlined /> LAB ENVIRONMENT
                    </Tag>
                </Header>

                <Content className="app-content">
                    {children}
                </Content>
            </Layout>
        </Layout>
    );
}

export default MainLayout;
