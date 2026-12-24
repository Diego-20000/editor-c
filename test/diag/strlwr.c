// espera: E-no-declarada
// errores: 1
#include <stdio.h>
#include <string.h>
int main() {
    char A[10] = "HOLA";
    strlwr(A);
    printf("%s", A);
}
