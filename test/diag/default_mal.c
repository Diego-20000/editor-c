// espera: E-switch
// errores: 1
#include <stdio.h>
int main() {
    int A = 2, B = 3, S = 0, I;
    switch (A) {
        case 2:
            S = 1;
            break;
        defaul:
            S = 2;
    }
    printf("%d%d%d", A, B, S);
}
