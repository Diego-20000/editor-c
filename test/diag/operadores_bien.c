// espera: limpio
#include <stdio.h>
int main() {
    int A = 5, Y = 1, O = 2;
    if ((A & 1) == 0 && !Y == 0) {
        Y = A && O;
    }
    scanf("%d", &A);
    if (!(A > 3) || Y) {
        O = - A;
    }
    printf("%d %d", Y, O);
}
