/*
 * (C) 2026. - Rafael Urben
 */
import { Navigate, Route, Routes } from "react-router-dom";
import AdminLayout from "@/pages/admin/AdminLayout.tsx";
import AdminUsersPage from "@/pages/admin/AdminUsersPage.tsx";
import AdminPiecesPage from "@/pages/admin/AdminPiecesPage.tsx";
import AdminRoomsPage from "@/pages/admin/AdminRoomsPage.tsx";
import NotFoundPage from "@/pages/error/NotFoundPage.tsx";

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to="users" replace />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="pieces" element={<AdminPiecesPage />} />
        <Route path="rooms" element={<AdminRoomsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
