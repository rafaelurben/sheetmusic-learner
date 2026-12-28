/*
 * (C) 2026. - Rafael Urben
 */
import ErrorPage from "./ErrorPage.tsx";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

export default function NotFoundPage() {
  const navigate = useNavigate();
  const { t } = useTranslation("errors");

  return (
    <ErrorPage
      title={t("notFound.title")}
      description={t("notFound.description")}
      action={() => {
        void navigate("/");
      }}
    />
  );
}
