
import { Card, Typography } from "antd";

const { Title, Text } = Typography;

function Rooms() {
    return (
        <Card>
            <Title level={3}>Rooms Management</Title>
            <Text type="secondary">
                Manage LAB-001 network rooms.
            </Text>
        </Card>
    );
}

export default Rooms;
