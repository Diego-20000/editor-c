// espera: limpio
#include <stdio.h>
int main() {
    char NOMBRE[20];
    scanf("%s", NOMBRE);
    printf("%-10s %c %d\n", NOMBRE, NOMBRE[0], NOMBRE[1]);
}
