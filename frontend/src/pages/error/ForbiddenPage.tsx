/*
 * (C) 2026. - Rafael Urben
 */
import ErrorPage from "./ErrorPage.tsx";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

export default function ForbiddenPage() {
  const navigate = useNavigate();
  const { t } = useTranslation("errors");

  return (
    <ErrorPage
      title={t("forbidden.title")}
      description={t("forbidden.description")}
      action={() => {
        void navigate("/");
      }}
    />
  );
}
