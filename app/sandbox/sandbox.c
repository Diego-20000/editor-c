/* sandbox.exe — ayudante de Editor C (Windows). Ejecuta el programa compilado del alumno aislado:
 *   - AppContainer: sin red, sin escribir fuera de la carpeta que se le da (solo lectura), sin tocar el resto del usuario.
 *   - Job Object: límite de memoria, de tiempo de CPU y un solo proceso; se mata todo si el ayudante termina.
 * Uso: sandbox.exe <carpeta> <programa.exe> <tiempo_ms> <memoria_MB>
 * Entrada, salida y errores se heredan de quien lo llama (tuberías de Node).
 * Códigos: el del programa; 124 = se pasó del tiempo; 125 = no se pudo armar el aislamiento (NO se ejecuta nada sin aislar). */
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <userenv.h>
#include <aclapi.h>
#include <stdio.h>
#include <stdlib.h>

#define FALLA(msg) do { fprintf(stderr, "sandbox: %s (error %lu)\n", msg, GetLastError()); return 125; } while (0)

static int dar_lectura(PSID sid, const wchar_t *ruta) {
  PACL viejo = NULL, nuevo = NULL; PSECURITY_DESCRIPTOR sd = NULL;
  if (GetNamedSecurityInfoW(ruta, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, &viejo, NULL, &sd) != ERROR_SUCCESS) return 0;
  EXPLICIT_ACCESSW ea; ZeroMemory(&ea, sizeof ea);
  ea.grfAccessPermissions = FILE_GENERIC_READ | FILE_GENERIC_EXECUTE;
  ea.grfAccessMode = GRANT_ACCESS; ea.grfInheritance = SUB_CONTAINERS_AND_OBJECTS_INHERIT;
  ea.Trustee.TrusteeForm = TRUSTEE_IS_SID; ea.Trustee.TrusteeType = TRUSTEE_IS_WELL_KNOWN_GROUP; ea.Trustee.ptstrName = (LPWSTR)sid;
  int ok = SetEntriesInAclW(1, &ea, viejo, &nuevo) == ERROR_SUCCESS
        && SetNamedSecurityInfoW((LPWSTR)ruta, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, nuevo, NULL) == ERROR_SUCCESS;
  if (nuevo) LocalFree(nuevo);
  if (sd) LocalFree(sd);
  return ok;
}

int wmain(int argc, wchar_t **argv) {
  if (argc != 5) { fprintf(stderr, "uso: sandbox <carpeta> <programa.exe> <tiempo_ms> <memoria_MB>\n"); return 125; }
  const wchar_t *carpeta = argv[1], *exe = argv[2];
  DWORD tiempo = (DWORD)_wtoi(argv[3]); SIZE_T mem = (SIZE_T)_wtoi(argv[4]) * 1024 * 1024;
  if (!tiempo || tiempo > 60000 || mem < 16u * 1024 * 1024 || mem > 1024u * 1024 * 1024) { fprintf(stderr, "sandbox: límites fuera de rango\n"); return 125; }

  /* 1) perfil de AppContainer (uno por usuario, se reutiliza) */
  PSID sid = NULL;
  HRESULT hr = CreateAppContainerProfile(L"EditorC.Sandbox", L"Editor C", L"Programas del alumno", NULL, 0, &sid);
  if (hr == HRESULT_FROM_WIN32(ERROR_ALREADY_EXISTS)) hr = DeriveAppContainerSidFromAppContainerName(L"EditorC.Sandbox", &sid);
  if (FAILED(hr) || !sid) FALLA("no se pudo crear el AppContainer");
  if (!dar_lectura(sid, carpeta)) FALLA("no se pudo dar lectura a la carpeta del programa");

  /* 2) Job Object: memoria, CPU, un solo proceso, nada de interfaz */
  HANDLE job = CreateJobObjectW(NULL, NULL);
  if (!job) FALLA("CreateJobObject");
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION lim; ZeroMemory(&lim, sizeof lim);
  lim.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS | JOB_OBJECT_LIMIT_PROCESS_MEMORY
    | JOB_OBJECT_LIMIT_JOB_MEMORY | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION | JOB_OBJECT_LIMIT_JOB_TIME;
  lim.BasicLimitInformation.ActiveProcessLimit = 1;
  lim.BasicLimitInformation.PerJobUserTimeLimit.QuadPart = (LONGLONG)(tiempo > 3000 ? 3000 : tiempo) * 10000;   /* CPU: 3 s como máximo */
  lim.ProcessMemoryLimit = mem; lim.JobMemoryLimit = mem;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &lim, sizeof lim)) FALLA("limites del Job");
  JOBOBJECT_BASIC_UI_RESTRICTIONS ui; ui.UIRestrictionsClass = JOB_OBJECT_UILIMIT_ALL;
  if (!SetInformationJobObject(job, JobObjectBasicUIRestrictions, &ui, sizeof ui)) FALLA("limites de interfaz");

  /* 3) entrada/salida heredadas: solo esas tres manijas pasan al hijo */
  HANDLE std[3] = { GetStdHandle(STD_INPUT_HANDLE), GetStdHandle(STD_OUTPUT_HANDLE), GetStdHandle(STD_ERROR_HANDLE) };
  for (int i = 0; i < 3; i++) { if (std[i] == INVALID_HANDLE_VALUE || std[i] == NULL) FALLA("falta una manija estandar"); SetHandleInformation(std[i], HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT); }

  SIZE_T tam = 0; InitializeProcThreadAttributeList(NULL, 3, 0, &tam);
  LPPROC_THREAD_ATTRIBUTE_LIST attr = (LPPROC_THREAD_ATTRIBUTE_LIST)HeapAlloc(GetProcessHeap(), 0, tam);
  if (!attr || !InitializeProcThreadAttributeList(attr, 3, 0, &tam)) FALLA("lista de atributos");
  SECURITY_CAPABILITIES cap; ZeroMemory(&cap, sizeof cap); cap.AppContainerSid = sid;   /* sin capacidades: sin red, sin nada */
  DWORD hijos = PROCESS_CREATION_CHILD_PROCESS_RESTRICTED;
  if (!UpdateProcThreadAttribute(attr, 0, PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &cap, sizeof cap, NULL, NULL)) FALLA("AppContainer en el proceso");
  if (!UpdateProcThreadAttribute(attr, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, std, sizeof std, NULL, NULL)) FALLA("lista de manijas");
  if (!UpdateProcThreadAttribute(attr, 0, PROC_THREAD_ATTRIBUTE_CHILD_PROCESS_POLICY, &hijos, sizeof hijos, NULL, NULL)) FALLA("politica de procesos hijos");

  STARTUPINFOEXW si; ZeroMemory(&si, sizeof si); si.StartupInfo.cb = sizeof si; si.lpAttributeList = attr;
  si.StartupInfo.dwFlags = STARTF_USESTDHANDLES; si.StartupInfo.hStdInput = std[0]; si.StartupInfo.hStdOutput = std[1]; si.StartupInfo.hStdError = std[2];
  wchar_t linea[1100]; swprintf(linea, 1100, L"\"%ls\"", exe);
  PROCESS_INFORMATION pi; ZeroMemory(&pi, sizeof pi);
  /* entorno vacío: el programa no ve variables del usuario */
  wchar_t vacio[2] = { 0, 0 };
  if (!CreateProcessW(NULL, linea, NULL, NULL, TRUE, EXTENDED_STARTUPINFO_PRESENT | CREATE_SUSPENDED | CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT,
                      vacio, carpeta, &si.StartupInfo, &pi)) FALLA("no se pudo iniciar el programa aislado");
  if (!AssignProcessToJobObject(job, pi.hProcess)) { TerminateProcess(pi.hProcess, 1); FALLA("no se pudo poner el programa en el Job"); }
  ResumeThread(pi.hThread);

  DWORD r = WaitForSingleObject(pi.hProcess, tiempo), codigo = 0;
  if (r == WAIT_TIMEOUT) { TerminateJobObject(job, 124); return 124; }
  GetExitCodeProcess(pi.hProcess, &codigo);
  CloseHandle(pi.hThread); CloseHandle(pi.hProcess); CloseHandle(job);
  return (int)codigo;
}
