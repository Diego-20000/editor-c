// espera: W-variable-tapada
#include <stdio.h>
int main() {
    int A = 2, B = 3, S = 0, I;
    for (I = 0; I < 3; I++) {
        int S = 0;
        S = S + I;
    }
    printf("%d%d%d", A, B, S);
}
