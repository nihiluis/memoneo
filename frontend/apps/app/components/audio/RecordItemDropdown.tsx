import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/reusables/DropdownMenu"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

interface RecordItemDropdownProps {
  handleDelete: () => void
  handleInspect: () => void
}

export default function RecordItemDropdown({ handleDelete, handleInspect }: RecordItemDropdownProps) {
  const { t } = useI18n()
  return (
    <DropdownMenuContent>
      <DropdownMenuItem onPress={handleInspect}>
        <MText>{t("records.inspect")}</MText>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onPress={handleDelete}>
        <MText className="text-destructive">{t("common.delete")}</MText>
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}
