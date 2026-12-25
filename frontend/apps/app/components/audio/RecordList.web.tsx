import { useCallback, useState } from "react"
import { useFocusEffect, useRouter } from "expo-router"
import { ScrollView, View } from "react-native"
import {
  deleteRecordFile,
  getRecordFiles,
  type RecordFileData,
} from "@/lib/audio/file.web"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import AudioRecorder from "./AudioRecorder.web"

export function RecordList() {
  const { t } = useI18n()
  const router = useRouter()
  const [records, setRecords] = useState<RecordFileData[]>([])
  const refresh = useCallback(() => {
    void getRecordFiles()
      .then(setRecords)
      .catch(error => Alert.alert(t("records.loadRecordingsFailed"), String(error)))
  }, [t])
  useFocusEffect(refresh)
  return (
    <View className="flex-1">
      <AudioRecorder onSaved={refresh} />
      <ScrollView className="flex-1 p-4">
        {!records.length && (
          <MText>{t("records.noRecordingsWeb")}</MText>
        )}
        {records.map(record => (
          <View
            key={record.filename}
            className="mb-3 flex-row items-center gap-3 border-b border-border pb-3"
          >
            <Button
              variant="ghost"
              className="flex-1"
              onPress={() => router.push(`/records/${record.filename}`)}
            >
              <MText>
                {record.title} · {record.dateString}
              </MText>
            </Button>
            <Button
              variant="danger"
              onPress={() =>
                Alert.alert(t("records.deleteRecordingTitle"), record.title, [
                  { text: t("common.cancel"), style: "cancel" },
                  {
                    text: t("common.delete"),
                    style: "destructive",
                    onPress: () => {
                      void deleteRecordFile(record)
                        .then(refresh)
                        .catch(error =>
                          Alert.alert(t("drawer.deleteFailed"), String(error))
                        )
                    },
                  },
                ])
              }
            >
              <MText>{t("common.delete")}</MText>
            </Button>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}
