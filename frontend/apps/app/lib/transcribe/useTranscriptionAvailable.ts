import { useQuery } from "@tanstack/react-query"
import { useAtomValue } from "jotai"

import { isAuthenticatedAtom } from "@/lib/auth/state"
import { getTranscribeUrl } from "@/lib/settings/urls"
import { supportsTranscription } from "./capabilities"

export function useTranscriptionAvailable() {
  const authenticated = useAtomValue(isAuthenticatedAtom)
  const url = getTranscribeUrl("/transcribe/capabilities")
  const { data, isSuccess } = useQuery({
    queryKey: ["transcription-capabilities", url],
    queryFn: () => supportsTranscription(url),
    enabled: authenticated,
    staleTime: 0,
    refetchInterval: 60_000,
  })
  return authenticated && isSuccess && data === true
}
