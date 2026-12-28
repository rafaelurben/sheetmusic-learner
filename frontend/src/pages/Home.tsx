import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowRightIcon, PlusIcon } from "lucide-react";
import { usePageTitle } from "@/zustand/pageTitleStore.ts";
import { useMainStore } from "@/zustand/mainStore.ts";
import SearchableObjectList from "@/components/home/SearchableObjectList.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shadcn/components/ui/card.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { CreateRoomDialog } from "@/components/dialogs/CreateRoomDialog.tsx";
import { CreatePieceDialog } from "@/components/dialogs/CreatePieceDialog.tsx";

export default function Home() {
  const { t } = useTranslation(["home", "common"]);
  usePageTitle(t("common:navigation.home"));

  const piecesRecord = useMainStore((state) => state.pieces);
  const roomsRecord = useMainStore((state) => state.rooms);

  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isCreatingPiece, setIsCreatingPiece] = useState(false);

  const pieces = useMemo(() => Object.values(piecesRecord), [piecesRecord]);
  const rooms = useMemo(() => Object.values(roomsRecord), [roomsRecord]);

  return (
    <div className="grid gap-4 md:grid-cols-2 p-2 pt-0">
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle>{t("home:welcome.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {t("home:welcome.description")}
          </p>
        </CardContent>
      </Card>

      <SearchableObjectList
        listTitle={t("common:navigation.pieces")}
        searchPlaceholder={t("home:piecesList.searchPlaceholder")}
        emptyListText={t("home:piecesList.emptyList")}
        emptySearchText={t("home:piecesList.emptySearch")}
        objects={pieces}
        searchKeys={[
          "description",
          "composer",
          "difficulty",
          "year",
          "bpmRange",
        ]}
        toPath={(piece) => `/pieces/${piece.id}`}
        headerAction={
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pieces">
                {t("home:actions.viewAll")}
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => {
                setIsCreatingPiece(true);
              }}
              aria-label={t("home:piecesList.createAriaLabel")}
            >
              <PlusIcon className="size-4" />
            </Button>
          </div>
        }
      />

      <SearchableObjectList
        listTitle={t("common:navigation.rooms")}
        searchPlaceholder={t("home:roomsList.searchPlaceholder")}
        emptyListText={t("home:roomsList.emptyList")}
        emptySearchText={t("home:roomsList.emptySearch")}
        objects={rooms}
        searchKeys={[]}
        toPath={(room) => `/rooms/${room.id}`}
        headerAction={
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/rooms">
                {t("home:actions.viewAll")}
                <ArrowRightIcon className="size-3.5" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={() => {
                setIsCreatingRoom(true);
              }}
              aria-label={t("home:roomsList.createAriaLabel")}
            >
              <PlusIcon className="size-4" />
            </Button>
          </div>
        }
      />

      <CreateRoomDialog
        open={isCreatingRoom}
        onOpenChange={setIsCreatingRoom}
      />
      <CreatePieceDialog
        open={isCreatingPiece}
        onOpenChange={setIsCreatingPiece}
      />
    </div>
  );
}
