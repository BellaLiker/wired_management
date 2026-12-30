
import { Card, Typography } from "antd";

const { Title, Text } = Typography;

function Settings() {
    return (
        <Card>
            <Title level={3}>System Settings</Title>
            <Text type="secondary">
                Configure network management settings.
            </Text>
        </Card>
    );
}

export default Settings;
