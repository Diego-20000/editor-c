// espera: limpio
#include <stdio.h>
int main() {
    int A = 2, B = 3, S = 0, I;
    for (int J = 0; J < 3; J++) {
        int P = J;
        S = S + P;
    }
    for (int J = 3; J > 0; J--) {
        int P = J;
        S = S + P;
    }
    for (I = 5; I >= 0; I--) {
        if (I == B) {
            continue;
        }
        A = A + I;
    }
    printf("%d%d%d", A, B, S);
}
