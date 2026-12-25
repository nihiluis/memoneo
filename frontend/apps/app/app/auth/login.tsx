import * as React from "react"
import { View } from "react-native"
import { useForm } from "react-hook-form"
import { FormInput } from "@/components/form/FormInput"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import Logo from "@/components/Logo"
import { Stack, useRouter } from "expo-router"
import { apiLogin } from "@/lib/auth/api"
import { authAtom, tokenAtom } from "@/lib/auth/state"
import { useAtom } from "jotai"
import { useMutation } from "@tanstack/react-query"
import { ErrorText } from "@/components/ui/ErrorText"
import { Spinner } from "@/components/ui/Spinner"
import { useEffect } from "react"
import MRootView from "@/components/ui/MRootView"
import { useI18n } from "@/lib/i18n"
type LoginFormData = {
  mail: string
  password: string
}

export default function LoginScreen() {
  const router = useRouter()
  const { t } = useI18n()

  const {
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<LoginFormData>({
    defaultValues: {
      mail: "",
      password: "",
    },
  })

  const [, setToken] = useAtom(tokenAtom)
  const [auth, setAuth] = useAtom(authAtom)
  const mutation = useMutation({
    mutationFn: (data: LoginFormData) => apiLogin(data.mail, data.password),
    onError: error => {
      setAuth(current => ({
        ...current,
        isLoading: false,
        isAuthenticated: false,
        error: error instanceof Error ? error.message : t("auth.signInFailed"),
      }))
    },
    onSuccess: data => {
      setAuth({
        isAuthenticated: data.success,
        isLoading: false,
        user: { id: data.userId, mail: data.mail },
        error: data.errorMessage,
        enckey: data.enckey ?? null,
      })

      setToken(data.token)
    },
  })

  useEffect(() => {
    if (auth.isAuthenticated) {
      router.replace("/")
    }
  }, [auth.isAuthenticated, router])

  async function onSubmit(data: LoginFormData) {
    mutation.mutate(data)
  }

  return (
    <MRootView>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />
      <View className="w-full max-w-md self-center">
        <View className="mb-8">
          <View className="items-center mb-4">
            <Logo width={128} height={128} />
          </View>
          <MText className="text-xl text-muted-foreground text-center">
            {t("auth.enterCredentials")}
          </MText>
        </View>

        <View className="mb-8">
          <FormInput
            control={control}
            name="mail"
            label={t("auth.email")}
            placeholder={t("auth.emailPlaceholder")}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            rules={{
              required: t("auth.emailRequired"),
              pattern: {
                value: /\S+@\S+\.\S+/,
                message: t("auth.emailInvalid"),
              },
            }}
            error={errors.mail?.message}
          />

          <FormInput
            control={control}
            name="password"
            label={t("auth.password")}
            placeholder={t("auth.passwordPlaceholder")}
            secureTextEntry
            rules={{
              required: t("auth.passwordRequired"),
              minLength: {
                value: 8,
                message: t("auth.passwordMinLength"),
              },
            }}
            error={errors.password?.message}
          />
          {!!auth.error && <ErrorText>{auth.error}</ErrorText>}
        </View>

        <Button size="lg" onPress={() => handleSubmit(onSubmit)()}>
          {!mutation.isPending && <MText>{t("auth.signInTitle")}</MText>}
          {mutation.isPending && <Spinner />}
        </Button>
      </View>
    </MRootView>
  )
}
