// espera: limpio
#include <stdio.h>
float Celsius(float F) {
    return 5.0 / 9 * (F - 32);
}
int main() {
    int A = 7, B = 2;
    float C = 3;
    printf("%.2f %d %.2f %.2f", Celsius(50), A / B, (float)A / B * C, 4 / 2 * C);
}
