
import { BrowserRouter, Routes, Route } from "react-router-dom";

import MainLayout from "./components/layout/MainLayout";

import Dashboard from "./pages/Dashboard/Dashboard";
import Devices from "./pages/Devices/Devices";
import Interfaces from "./pages/Interfaces/Interfaces";
import Traffic from "./pages/Traffic/Traffic";
import Rooms from "./pages/Rooms/Rooms";
import Settings from "./pages/Settings/Settings";

function App() {
    return (
        <BrowserRouter>
            <MainLayout>
                <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/devices" element={<Devices />} />
                    <Route path="/interfaces" element={<Interfaces />} />
                    <Route path="/traffic" element={<Traffic />} />
                    <Route path="/rooms" element={<Rooms />} />
                    <Route path="/settings" element={<Settings />} />
                </Routes>
            </MainLayout>
        </BrowserRouter>
    );
}

export default App;
